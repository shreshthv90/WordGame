from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Cookie, Response
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta
import httpx
# emergentintegrations is used for LLM services, not needed for auth in this case
import socketio
import json
import random
import string

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")

# Socket.IO setup for real-time gameplay
sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins="*",
    logger=True
)
socket_app = socketio.ASGIApp(sio, app)

# Game state storage
active_rooms = {}
player_sessions = {}

# Models
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: str
    name: str
    picture: Optional[str] = None
    elo_rating: int = 1200
    games_played: int = 0
    games_won: int = 0
    total_score: int = 0
    created_at: datetime = Field(default_factory=datetime.utcnow)

class Room(BaseModel):
    id: str = Field(default_factory=lambda: ''.join(random.choices(string.ascii_uppercase + string.digits, k=6)))
    creator_id: str
    players: List[Dict[str, Any]] = Field(default_factory=list)
    max_players: int = 8
    timer_minutes: int = 4
    status: str = "waiting"  # waiting, playing, finished
    created_at: datetime = Field(default_factory=datetime.utcnow)
    current_round: int = 0
    letters: List[str] = Field(default_factory=list)

class Word(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    word: str
    length: int
    is_valid: bool = True

class GameSession(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    room_id: str
    player_id: str
    words_found: List[str] = Field(default_factory=list)
    score: int = 0
    finished_at: Optional[datetime] = None

# Authentication dependency
async def get_current_user(session_token: Optional[str] = Cookie(None, alias="session_token")):
    if not session_token:
        raise HTTPException(status_code=401, detail="No session token")
    
    # Verify session with database
    session_data = await db.sessions.find_one({"session_token": session_token})
    if not session_data or session_data["expires_at"] < datetime.utcnow():
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    
    user = await db.users.find_one({"id": session_data["user_id"]})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    
    return User(**user)

# Authentication routes
@api_router.post("/auth/session")
async def create_session(session_id: str, response: Response):
    # Call Emergent auth API
    async with httpx.AsyncClient() as client:
        headers = {"X-Session-ID": session_id}
        auth_response = await client.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers=headers
        )
    
    if auth_response.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session")
    
    user_data = auth_response.json()
    
    # Check if user exists, create if not
    existing_user = await db.users.find_one({"email": user_data["email"]})
    if not existing_user:
        user = User(
            email=user_data["email"],
            name=user_data["name"],
            picture=user_data.get("picture", "")
        )
        await db.users.insert_one(user.dict())
        user_id = user.id
    else:
        user_id = existing_user["id"]
    
    # Create session
    session_token = str(uuid.uuid4())
    session_data = {
        "session_token": session_token,
        "user_id": user_id,
        "created_at": datetime.utcnow(),
        "expires_at": datetime.utcnow() + timedelta(days=7)
    }
    await db.sessions.insert_one(session_data)
    
    # Set HTTP-only cookie
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=7 * 24 * 60 * 60,  # 7 days
        path="/"
    )
    
    return {"message": "Session created", "user_id": user_id}

@api_router.get("/auth/me")
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

@api_router.post("/auth/logout")
async def logout(response: Response, session_token: Optional[str] = Cookie(None, alias="session_token")):
    if session_token:
        await db.sessions.delete_one({"session_token": session_token})
    
    response.delete_cookie("session_token", path="/")
    return {"message": "Logged out"}

# Game routes
@api_router.post("/rooms", response_model=Room)
async def create_room(
    timer_minutes: int = 4,
    max_players: int = 8,
    current_user: User = Depends(get_current_user)
):
    room = Room(
        creator_id=current_user.id,
        timer_minutes=timer_minutes,
        max_players=max_players,
        players=[{
            "id": current_user.id,
            "name": current_user.name,
            "picture": current_user.picture,
            "score": 0,
            "ready": False
        }]
    )
    
    await db.rooms.insert_one(room.dict())
    active_rooms[room.id] = room.dict()
    
    return room

@api_router.get("/rooms/{room_id}")
async def get_room(room_id: str):
    room = await db.rooms.find_one({"id": room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return Room(**room)

@api_router.post("/rooms/{room_id}/join")
async def join_room(room_id: str, current_user: User = Depends(get_current_user)):
    room_data = await db.rooms.find_one({"id": room_id})
    if not room_data:
        raise HTTPException(status_code=404, detail="Room not found")
    
    room = Room(**room_data)
    
    if len(room.players) >= room.max_players:
        raise HTTPException(status_code=400, detail="Room is full")
    
    if room.status != "waiting":
        raise HTTPException(status_code=400, detail="Game already started")
    
    # Check if player already in room
    if any(p["id"] == current_user.id for p in room.players):
        raise HTTPException(status_code=400, detail="Already in room")
    
    # Add player to room
    room.players.append({
        "id": current_user.id,
        "name": current_user.name,
        "picture": current_user.picture,
        "score": 0,
        "ready": False
    })
    
    await db.rooms.update_one(
        {"id": room_id},
        {"$set": {"players": room.players}}
    )
    
    active_rooms[room_id] = room.dict()
    
    # Emit to room members
    await sio.emit("player_joined", {
        "room_id": room_id,
        "player": {"id": current_user.id, "name": current_user.name, "picture": current_user.picture},
        "players": room.players
    }, room=room_id)
    
    return {"message": "Joined room", "room": room}

@api_router.get("/leaderboard")
async def get_leaderboard():
    users = await db.users.find().sort("elo_rating", -1).limit(50).to_list(50)
    return [User(**user) for user in users]

@api_router.get("/profile/{user_id}")
async def get_user_profile(user_id: str):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get recent games
    games = await db.game_sessions.find({"player_id": user_id}).sort("created_at", -1).limit(10).to_list(10)
    
    return {
        "user": User(**user),
        "recent_games": games
    }

# Socket.IO events for real-time gameplay
@sio.event
async def connect(sid, environ):
    print(f"Client {sid} connected")

@sio.event
async def disconnect(sid):
    print(f"Client {sid} disconnected")
    # Remove from any active rooms
    for room_id, room_data in active_rooms.items():
        if sid in room_data.get("connections", []):
            room_data["connections"].remove(sid)

@sio.event
async def join_room_socket(sid, data):
    room_id = data.get("room_id")
    if room_id in active_rooms:
        await sio.enter_room(sid, room_id)
        if "connections" not in active_rooms[room_id]:
            active_rooms[room_id]["connections"] = []
        active_rooms[room_id]["connections"].append(sid)
        
        await sio.emit("room_joined", {"room_id": room_id}, room=sid)

@sio.event
async def player_ready(sid, data):
    room_id = data.get("room_id")
    player_id = data.get("player_id")
    
    if room_id in active_rooms:
        # Update player ready status
        for player in active_rooms[room_id]["players"]:
            if player["id"] == player_id:
                player["ready"] = True
                break
        
        # Check if all players ready
        all_ready = all(p["ready"] for p in active_rooms[room_id]["players"])
        if all_ready and len(active_rooms[room_id]["players"]) >= 2:
            # Start game
            await start_game(room_id)

async def start_game(room_id: str):
    if room_id not in active_rooms:
        return
    
    # Generate random letters for the game
    vowels = "AEIOU"
    consonants = "BCDFGHJKLMNPQRSTVWXYZ"
    letters = []
    
    # Ensure good mix of vowels and consonants
    letters.extend(random.choices(vowels, k=3))
    letters.extend(random.choices(consonants, k=6))
    random.shuffle(letters)
    
    active_rooms[room_id]["letters"] = letters
    active_rooms[room_id]["status"] = "playing"
    active_rooms[room_id]["start_time"] = datetime.utcnow()
    
    # Update database
    await db.rooms.update_one(
        {"id": room_id},
        {"$set": {"status": "playing", "letters": letters}}
    )
    
    # Emit game start to all players
    await sio.emit("game_started", {
        "room_id": room_id,
        "letters": letters,
        "timer_minutes": active_rooms[room_id]["timer_minutes"]
    }, room=room_id)

@sio.event
async def submit_word(sid, data):
    room_id = data.get("room_id")
    player_id = data.get("player_id")
    word = data.get("word", "").upper()
    
    if room_id not in active_rooms:
        return
    
    room_data = active_rooms[room_id]
    
    # Validate word can be formed from available letters
    available_letters = room_data["letters"][:]
    for letter in word:
        if letter in available_letters:
            available_letters.remove(letter)
        else:
            await sio.emit("word_invalid", {"reason": "Cannot form word from available letters"}, room=sid)
            return
    
    # Check word length (3-6 letters)
    if len(word) < 3 or len(word) > 6:
        await sio.emit("word_invalid", {"reason": "Word must be 3-6 letters"}, room=sid)
        return
    
    # TODO: Check against dictionary (for now, accept all valid formation words)
    score = calculate_word_score(word)
    
    # Update player score
    for player in room_data["players"]:
        if player["id"] == player_id:
            if "words" not in player:
                player["words"] = []
            if word not in player["words"]:
                player["words"].append(word)
                player["score"] += score
                
                # Emit to room
                await sio.emit("word_accepted", {
                    "player_id": player_id,
                    "word": word,
                    "score": score,
                    "total_score": player["score"]
                }, room=room_id)
            else:
                await sio.emit("word_invalid", {"reason": "Word already used"}, room=sid)
            break

def calculate_word_score(word: str) -> int:
    # Scrabble-like scoring
    letter_scores = {
        'A': 1, 'B': 3, 'C': 3, 'D': 2, 'E': 1, 'F': 4, 'G': 2, 'H': 4, 'I': 1,
        'J': 8, 'K': 5, 'L': 1, 'M': 3, 'N': 1, 'O': 1, 'P': 3, 'Q': 10, 'R': 1,
        'S': 1, 'T': 1, 'U': 1, 'V': 4, 'W': 4, 'X': 8, 'Y': 4, 'Z': 10
    }
    
    base_score = sum(letter_scores.get(letter, 1) for letter in word)
    
    # Length bonus
    if len(word) == 6:
        base_score *= 2
    elif len(word) == 5:
        base_score = int(base_score * 1.5)
    
    return base_score

# Include router
app.include_router(api_router)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

# Mount the socket app as the main app
app = socket_app

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="0.0.0.0", port=8001, reload=True)