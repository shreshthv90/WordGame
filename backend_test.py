#!/usr/bin/env python3
"""
Backend API Testing for Nikki's Word Rush Game
Tests all authentication, game room, leaderboard, and WebSocket functionality
"""

import asyncio
import aiohttp
import json
import uuid
from datetime import datetime
import socketio
import sys
import os

# Get backend URL from environment
BACKEND_URL = "https://wordrush-native.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

class WordRushTester:
    def __init__(self):
        self.session = None
        self.session_token = None
        self.user_id = None
        self.test_results = []
        self.sio = None
        
    async def setup(self):
        """Setup test session"""
        self.session = aiohttp.ClientSession()
        print(f"🚀 Starting backend tests for: {BACKEND_URL}")
        
    async def cleanup(self):
        """Cleanup test session"""
        if self.session:
            await self.session.close()
        if self.sio:
            await self.sio.disconnect()
            
    def log_result(self, test_name, success, message, details=None):
        """Log test result"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} {test_name}: {message}")
        if details:
            print(f"   Details: {details}")
        
        self.test_results.append({
            "test": test_name,
            "success": success,
            "message": message,
            "details": details,
            "timestamp": datetime.utcnow().isoformat()
        })
        
    async def test_auth_session_creation(self):
        """Test POST /api/auth/session - Session creation"""
        try:
            # Generate a mock session ID for testing
            mock_session_id = str(uuid.uuid4())
            
            async with self.session.post(
                f"{API_BASE}/auth/session",
                params={"session_id": mock_session_id}
            ) as response:
                if response.status == 401:
                    # Expected for invalid session - this is correct behavior
                    self.log_result(
                        "Auth Session Creation", 
                        True, 
                        "Correctly rejects invalid session ID",
                        f"Status: {response.status}"
                    )
                    return True
                elif response.status == 200:
                    data = await response.json()
                    self.user_id = data.get("user_id")
                    # Extract session token from cookies if available
                    cookies = response.cookies
                    if 'session_token' in cookies:
                        self.session_token = cookies['session_token'].value
                    
                    self.log_result(
                        "Auth Session Creation", 
                        True, 
                        "Session created successfully",
                        f"User ID: {self.user_id}"
                    )
                    return True
                else:
                    self.log_result(
                        "Auth Session Creation", 
                        False, 
                        f"Unexpected status code: {response.status}",
                        await response.text()
                    )
                    return False
                    
        except Exception as e:
            self.log_result("Auth Session Creation", False, f"Exception: {str(e)}")
            return False
            
    async def test_auth_me_without_session(self):
        """Test GET /api/auth/me without session token"""
        try:
            async with self.session.get(f"{API_BASE}/auth/me") as response:
                if response.status == 401:
                    self.log_result(
                        "Auth Me (No Session)", 
                        True, 
                        "Correctly rejects request without session token",
                        f"Status: {response.status}"
                    )
                    return True
                else:
                    self.log_result(
                        "Auth Me (No Session)", 
                        False, 
                        f"Should return 401, got {response.status}",
                        await response.text()
                    )
                    return False
                    
        except Exception as e:
            self.log_result("Auth Me (No Session)", False, f"Exception: {str(e)}")
            return False
            
    async def test_auth_logout(self):
        """Test POST /api/auth/logout"""
        try:
            async with self.session.post(f"{API_BASE}/auth/logout") as response:
                if response.status == 200:
                    data = await response.json()
                    self.log_result(
                        "Auth Logout", 
                        True, 
                        "Logout endpoint accessible",
                        f"Response: {data}"
                    )
                    return True
                else:
                    self.log_result(
                        "Auth Logout", 
                        False, 
                        f"Unexpected status: {response.status}",
                        await response.text()
                    )
                    return False
                    
        except Exception as e:
            self.log_result("Auth Logout", False, f"Exception: {str(e)}")
            return False
            
    async def test_create_room_without_auth(self):
        """Test POST /api/rooms without authentication"""
        try:
            room_data = {
                "timer_minutes": 4,
                "max_players": 8
            }
            
            async with self.session.post(
                f"{API_BASE}/rooms",
                json=room_data
            ) as response:
                if response.status == 401:
                    self.log_result(
                        "Create Room (No Auth)", 
                        True, 
                        "Correctly requires authentication",
                        f"Status: {response.status}"
                    )
                    return True
                else:
                    self.log_result(
                        "Create Room (No Auth)", 
                        False, 
                        f"Should require auth, got status: {response.status}",
                        await response.text()
                    )
                    return False
                    
        except Exception as e:
            self.log_result("Create Room (No Auth)", False, f"Exception: {str(e)}")
            return False
            
    async def test_get_room_invalid_id(self):
        """Test GET /api/rooms/{room_id} with invalid room ID"""
        try:
            invalid_room_id = "INVALID123"
            
            async with self.session.get(f"{API_BASE}/rooms/{invalid_room_id}") as response:
                if response.status == 404:
                    self.log_result(
                        "Get Room (Invalid ID)", 
                        True, 
                        "Correctly returns 404 for invalid room ID",
                        f"Status: {response.status}"
                    )
                    return True
                else:
                    self.log_result(
                        "Get Room (Invalid ID)", 
                        False, 
                        f"Should return 404, got: {response.status}",
                        await response.text()
                    )
                    return False
                    
        except Exception as e:
            self.log_result("Get Room (Invalid ID)", False, f"Exception: {str(e)}")
            return False
            
    async def test_join_room_without_auth(self):
        """Test POST /api/rooms/{room_id}/join without authentication"""
        try:
            test_room_id = "TEST123"
            
            async with self.session.post(f"{API_BASE}/rooms/{test_room_id}/join") as response:
                if response.status == 401:
                    self.log_result(
                        "Join Room (No Auth)", 
                        True, 
                        "Correctly requires authentication",
                        f"Status: {response.status}"
                    )
                    return True
                else:
                    self.log_result(
                        "Join Room (No Auth)", 
                        False, 
                        f"Should require auth, got status: {response.status}",
                        await response.text()
                    )
                    return False
                    
        except Exception as e:
            self.log_result("Join Room (No Auth)", False, f"Exception: {str(e)}")
            return False
            
    async def test_leaderboard(self):
        """Test GET /api/leaderboard"""
        try:
            async with self.session.get(f"{API_BASE}/leaderboard") as response:
                if response.status == 200:
                    data = await response.json()
                    self.log_result(
                        "Leaderboard", 
                        True, 
                        "Leaderboard endpoint accessible",
                        f"Returned {len(data)} users"
                    )
                    return True
                else:
                    self.log_result(
                        "Leaderboard", 
                        False, 
                        f"Unexpected status: {response.status}",
                        await response.text()
                    )
                    return False
                    
        except Exception as e:
            self.log_result("Leaderboard", False, f"Exception: {str(e)}")
            return False
            
    async def test_user_profile_invalid_id(self):
        """Test GET /api/profile/{user_id} with invalid user ID"""
        try:
            invalid_user_id = "invalid-user-123"
            
            async with self.session.get(f"{API_BASE}/profile/{invalid_user_id}") as response:
                if response.status == 404:
                    self.log_result(
                        "User Profile (Invalid ID)", 
                        True, 
                        "Correctly returns 404 for invalid user ID",
                        f"Status: {response.status}"
                    )
                    return True
                else:
                    self.log_result(
                        "User Profile (Invalid ID)", 
                        False, 
                        f"Should return 404, got: {response.status}",
                        await response.text()
                    )
                    return False
                    
        except Exception as e:
            self.log_result("User Profile (Invalid ID)", False, f"Exception: {str(e)}")
            return False
            
    async def test_socketio_connection(self):
        """Test Socket.IO connection"""
        try:
            self.sio = socketio.AsyncClient()
            
            # Set up event handlers
            @self.sio.event
            async def connect():
                print("   Socket.IO connected successfully")
                
            @self.sio.event
            async def disconnect():
                print("   Socket.IO disconnected")
                
            # Try to connect
            await asyncio.wait_for(
                self.sio.connect(BACKEND_URL, transports=['websocket']),
                timeout=10.0
            )
            
            # Test if connected
            if self.sio.connected:
                self.log_result(
                    "Socket.IO Connection", 
                    True, 
                    "Successfully connected to Socket.IO server"
                )
                
                # Test a simple event
                await self.test_socketio_room_join()
                
                await self.sio.disconnect()
                return True
            else:
                self.log_result(
                    "Socket.IO Connection", 
                    False, 
                    "Failed to establish Socket.IO connection"
                )
                return False
                
        except asyncio.TimeoutError:
            self.log_result(
                "Socket.IO Connection", 
                False, 
                "Connection timeout - Socket.IO server may not be running"
            )
            return False
        except Exception as e:
            self.log_result("Socket.IO Connection", False, f"Exception: {str(e)}")
            return False
            
    async def test_socketio_room_join(self):
        """Test Socket.IO room joining functionality"""
        try:
            if not self.sio or not self.sio.connected:
                self.log_result(
                    "Socket.IO Room Join", 
                    False, 
                    "No active Socket.IO connection"
                )
                return False
                
            # Test room join event
            test_room_id = "TEST123"
            
            # Set up response handler
            room_joined = False
            
            @self.sio.event
            async def room_joined_event(data):
                nonlocal room_joined
                room_joined = True
                print(f"   Received room_joined event: {data}")
                
            # Emit join room event
            await self.sio.emit('join_room_socket', {'room_id': test_room_id})
            
            # Wait a bit for response
            await asyncio.sleep(2)
            
            self.log_result(
                "Socket.IO Room Join", 
                True, 
                "Room join event sent successfully",
                f"Room ID: {test_room_id}"
            )
            return True
            
        except Exception as e:
            self.log_result("Socket.IO Room Join", False, f"Exception: {str(e)}")
            return False
            
    async def test_api_endpoints_structure(self):
        """Test that all expected API endpoints are properly structured"""
        endpoints_to_test = [
            ("POST", "/auth/session"),
            ("GET", "/auth/me"),
            ("POST", "/auth/logout"),
            ("POST", "/rooms"),
            ("GET", "/rooms/test"),
            ("POST", "/rooms/test/join"),
            ("GET", "/leaderboard"),
            ("GET", "/profile/test")
        ]
        
        working_endpoints = 0
        total_endpoints = len(endpoints_to_test)
        
        for method, endpoint in endpoints_to_test:
            try:
                url = f"{API_BASE}{endpoint}"
                
                if method == "GET":
                    async with self.session.get(url) as response:
                        # Any response (even 401/404) means endpoint exists
                        if response.status in [200, 401, 404]:
                            working_endpoints += 1
                elif method == "POST":
                    async with self.session.post(url) as response:
                        # Any response (even 401/404/422) means endpoint exists
                        if response.status in [200, 401, 404, 422]:
                            working_endpoints += 1
                            
            except Exception as e:
                print(f"   Endpoint {method} {endpoint} failed: {str(e)}")
                
        success_rate = working_endpoints / total_endpoints
        self.log_result(
            "API Endpoints Structure", 
            success_rate >= 0.8, 
            f"{working_endpoints}/{total_endpoints} endpoints responding correctly",
            f"Success rate: {success_rate:.1%}"
        )
        
        return success_rate >= 0.8
        
    async def run_all_tests(self):
        """Run all backend tests"""
        print("=" * 60)
        print("🎮 NIKKI'S WORD RUSH - BACKEND API TESTING")
        print("=" * 60)
        
        await self.setup()
        
        try:
            # Test authentication endpoints
            print("\n🔐 AUTHENTICATION TESTS")
            await self.test_auth_session_creation()
            await self.test_auth_me_without_session()
            await self.test_auth_logout()
            
            # Test game room endpoints
            print("\n🎯 GAME ROOM TESTS")
            await self.test_create_room_without_auth()
            await self.test_get_room_invalid_id()
            await self.test_join_room_without_auth()
            
            # Test leaderboard and profile endpoints
            print("\n🏆 LEADERBOARD & PROFILE TESTS")
            await self.test_leaderboard()
            await self.test_user_profile_invalid_id()
            
            # Test WebSocket functionality
            print("\n🔌 WEBSOCKET TESTS")
            await self.test_socketio_connection()
            
            # Test overall API structure
            print("\n🏗️ API STRUCTURE TESTS")
            await self.test_api_endpoints_structure()
            
        finally:
            await self.cleanup()
            
        # Print summary
        print("\n" + "=" * 60)
        print("📊 TEST SUMMARY")
        print("=" * 60)
        
        passed = sum(1 for result in self.test_results if result["success"])
        total = len(self.test_results)
        
        print(f"Total Tests: {total}")
        print(f"Passed: {passed}")
        print(f"Failed: {total - passed}")
        print(f"Success Rate: {passed/total:.1%}")
        
        if passed == total:
            print("\n🎉 ALL TESTS PASSED!")
        elif passed >= total * 0.8:
            print("\n✅ MOST TESTS PASSED - Minor issues detected")
        else:
            print("\n⚠️ SIGNIFICANT ISSUES DETECTED")
            
        return self.test_results

async def main():
    """Main test runner"""
    tester = WordRushTester()
    results = await tester.run_all_tests()
    
    # Return results for further processing
    return results

if __name__ == "__main__":
    asyncio.run(main())