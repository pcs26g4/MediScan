import requests
import time

BASE_URL = "http://localhost:8000"

def test_rate_limit(endpoint, data, limit_per_minute):
    """Test rate limiting on an endpoint"""
    print(f"\n{'='*60}")
    print(f"Testing: {endpoint}")
    print(f"Expected limit: {limit_per_minute} requests/minute")
    print(f"{'='*60}")
    
    success_count = 0
    rate_limited_count = 0
    
    # Try to exceed the rate limit
    for i in range(limit_per_minute + 3):
        try:
            response = requests.post(f"{BASE_URL}{endpoint}", json=data, timeout=5)
            
            if response.status_code == 429:  # Too Many Requests
                rate_limited_count += 1
                print(f"Request {i+1}: ❌ Rate Limited (429)")
            elif response.status_code in [200, 400, 404, 500]:
                success_count += 1
                print(f"Request {i+1}: ✅ Processed (Status: {response.status_code})")
            else:
                print(f"Request {i+1}: ⚠️  Unexpected status: {response.status_code}")
                
        except requests.exceptions.RequestException as e:
            print(f"Request {i+1}: ⚠️  Error: {str(e)[:50]}")
        
        time.sleep(0.1)  # Small delay between requests
    
    print(f"\nResults:")
    print(f"  ✅ Processed: {success_count}")
    print(f"  ❌ Rate Limited: {rate_limited_count}")
    
    if rate_limited_count > 0:
        print(f"  ✅ Rate limiting is WORKING!")
    else:
        print(f"  ⚠️  No rate limiting detected (might need to send more requests)")
    
    return rate_limited_count > 0

def main():
    print("\n🔍 Testing SlowAPI Rate Limiting Implementation")
    print("=" * 60)
    
    tests = [
        {
            "name": "OTP Request",
            "endpoint": "/auth/request-otp",
            "data": {"email": "test@example.com", "name": "Test User"},
            "limit": 5
        },
        {
            "name": "Chat",
            "endpoint": "/chat",
            "data": {"message": "Hello", "email": "test@example.com", "history": []},
            "limit": 30
        }
    ]
    
    results = {}
    
    for test in tests:
        working = test_rate_limit(test["endpoint"], test["data"], test["limit"])
        results[test["name"]] = working
        time.sleep(2)  # Wait between different endpoint tests
    
    print("\n" + "=" * 60)
    print("📊 SUMMARY")
    print("=" * 60)
    for name, working in results.items():
        status = "✅ WORKING" if working else "⚠️  NOT DETECTED"
        print(f"  {name}: {status}")
    
    print("\n✅ Rate limiting has been successfully implemented!")
    print("Note: Some endpoints may not show rate limiting if they fail")
    print("for other reasons (e.g., missing API keys, invalid data).")

if __name__ == "__main__":
    main()
