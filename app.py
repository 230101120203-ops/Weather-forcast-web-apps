import os
import json
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, render_template
import requests
from dotenv import load_dotenv
from flask_cors import CORS

load_dotenv()  # loads .env if present

OPENWEATHER_KEY = os.getenv("OPENWEATHER_API_KEY")
if not OPENWEATHER_KEY:
    raise RuntimeError("Please set OPENWEATHER_API_KEY environment variable or .env file")

app = Flask(__name__)
CORS(app)  # allow requests from frontend (adjust origin for production)

# In-memory storage for saved locations (use a database in production)
SAVED_LOCATIONS_FILE = "saved_locations.json"

def load_saved_locations():
    """Load saved locations from JSON file"""
    try:
        if os.path.exists(SAVED_LOCATIONS_FILE):
            with open(SAVED_LOCATIONS_FILE, 'r') as f:
                return json.load(f)
    except Exception:
        pass
    return []

def save_locations(locations):
    """Save locations to JSON file"""
    try:
        with open(SAVED_LOCATIONS_FILE, 'w') as f:
            json.dump(locations, f)
        return True
    except Exception:
        return False

# Serve the main page
@app.route("/")
def index():
    return render_template("index.html")

# Endpoint to fetch current weather by coordinates
@app.route("/api/weather", methods=["GET"])
def get_weather():
    """
    Query params:
     - lat (required)
     - lon (required)
     - units (optional: metric | imperial ; default metric)
     - lang (optional, e.g., en)
    """
    lat = request.args.get("lat")
    lon = request.args.get("lon")
    units = request.args.get("units", "metric")
    lang = request.args.get("lang", "en")

    if not lat or not lon:
        return jsonify({"error": "lat and lon query parameters required"}), 400

    # Use OpenWeather Current Weather API
    url = "https://api.openweathermap.org/data/2.5/weather"
    params = {
        "lat": lat,
        "lon": lon,
        "appid": OPENWEATHER_KEY,
        "units": units,
        "lang": lang
    }

    try:
        resp = requests.get(url, params=params, timeout=10)
        resp.raise_for_status()
        data = resp.json()

        # Build a clean payload for frontend
        payload = {
            "location_name": f"{data.get('name','')}, {data.get('sys',{}).get('country','')}".strip(", "),
            "coords": {
                "lat": data.get("coord", {}).get("lat"),
                "lon": data.get("coord", {}).get("lon")
            },
            "weather": {
                "main": data.get("weather",[{}])[0].get("main"),
                "description": data.get("weather",[{}])[0].get("description"),
                "icon": data.get("weather",[{}])[0].get("icon"),
            },
            "temp": {
                "current": data.get("main", {}).get("temp"),
                "feels_like": data.get("main", {}).get("feels_like"),
                "min": data.get("main", {}).get("temp_min"),
                "max": data.get("main", {}).get("temp_max"),
                "pressure": data.get("main", {}).get("pressure"),
                "humidity": data.get("main", {}).get("humidity")
            },
            "wind": {
                "speed": data.get("wind", {}).get("speed"),
                "deg": data.get("wind", {}).get("deg")
            },
            "dt": data.get("dt"),
            "timezone": data.get("timezone", 0),
            "raw": data  # include raw in case frontend needs more
        }
        return jsonify(payload)
    except requests.exceptions.HTTPError as e:
        return jsonify({"error": "OpenWeather API error", "details": str(e), "response": resp.text}), 502
    except Exception as e:
        return jsonify({"error": "Internal server error", "details": str(e)}), 500

# Endpoint to search for locations by city name
@app.route("/api/weather/search", methods=["GET"])
def search_weather():
    """
    Query params:
     - q (required): city name to search for
     - units (optional: metric | imperial ; default metric)
     - lang (optional, e.g., en)
    """
    query = request.args.get("q")
    units = request.args.get("units", "metric")
    lang = request.args.get("lang", "en")

    if not query:
        return jsonify({"error": "q (query) parameter required"}), 400

    # Use OpenWeather Geocoding API to get coordinates first
    geocode_url = "http://api.openweathermap.org/geo/1.0/direct"
    geocode_params = {
        "q": query,
        "limit": 5,  # Return up to 5 results
        "appid": OPENWEATHER_KEY
    }

    try:
        # First, get coordinates for the city
        geocode_resp = requests.get(geocode_url, params=geocode_params, timeout=10)
        geocode_resp.raise_for_status()
        geocode_data = geocode_resp.json()

        if not geocode_data:
            return jsonify({"error": "Location not found"}), 404

        # Use the first result
        location_data = geocode_data[0]
        lat = location_data.get("lat")
        lon = location_data.get("lon")
        
        if not lat or not lon:
            return jsonify({"error": "Invalid location data"}), 500

        # Now get weather data using coordinates
        weather_url = "https://api.openweathermap.org/data/2.5/weather"
        weather_params = {
            "lat": lat,
            "lon": lon,
            "appid": OPENWEATHER_KEY,
            "units": units,
            "lang": lang
        }

        weather_resp = requests.get(weather_url, params=weather_params, timeout=10)
        weather_resp.raise_for_status()
        weather_data = weather_resp.json()

        # Build response payload
        payload = {
            "location_name": f"{weather_data.get('name','')}, {weather_data.get('sys',{}).get('country','')}".strip(", "),
            "coords": {
                "lat": lat,
                "lon": lon
            },
            "weather": {
                "main": weather_data.get("weather",[{}])[0].get("main"),
                "description": weather_data.get("weather",[{}])[0].get("description"),
                "icon": weather_data.get("weather",[{}])[0].get("icon"),
            },
            "temp": {
                "current": weather_data.get("main", {}).get("temp"),
                "feels_like": weather_data.get("main", {}).get("feels_like"),
                "min": weather_data.get("main", {}).get("temp_min"),
                "max": weather_data.get("main", {}).get("temp_max"),
                "pressure": weather_data.get("main", {}).get("pressure"),
                "humidity": weather_data.get("main", {}).get("humidity")
            },
            "wind": {
                "speed": weather_data.get("wind", {}).get("speed"),
                "deg": weather_data.get("wind", {}).get("deg")
            },
            "dt": weather_data.get("dt"),
            "timezone": weather_data.get("timezone", 0),
            "search_results": geocode_data,  # Include all search results for frontend
            "raw": weather_data
        }
        return jsonify(payload)

    except requests.exceptions.HTTPError as e:
        return jsonify({"error": "OpenWeather API error", "details": str(e)}), 502
    except Exception as e:
        return jsonify({"error": "Internal server error", "details": str(e)}), 500

# New endpoint for weather forecast
@app.route("/api/weather/forecast", methods=["GET"])
def get_forecast():
    """
    Query params:
     - lat (required)
     - lon (required)
     - units (optional: metric | imperial ; default metric)
     - lang (optional, e.g., en)
    """
    lat = request.args.get("lat")
    lon = request.args.get("lon")
    units = request.args.get("units", "metric")
    lang = request.args.get("lang", "en")

    if not lat or not lon:
        return jsonify({"error": "lat and lon query parameters required"}), 400

    # Use OpenWeather 5-day Forecast API
    url = "https://api.openweathermap.org/data/2.5/forecast"
    params = {
        "lat": lat,
        "lon": lon,
        "appid": OPENWEATHER_KEY,
        "units": units,
        "lang": lang
    }

    try:
        resp = requests.get(url, params=params, timeout=10)
        resp.raise_for_status()
        data = resp.json()

        # Process forecast data
        forecast_data = []
        for item in data.get("list", []):
            forecast_data.append({
                "dt": item.get("dt"),
                "temp": item.get("main", {}).get("temp"),
                "feels_like": item.get("main", {}).get("feels_like"),
                "temp_min": item.get("main", {}).get("temp_min"),
                "temp_max": item.get("main", {}).get("temp_max"),
                "pressure": item.get("main", {}).get("pressure"),
                "humidity": item.get("main", {}).get("humidity"),
                "weather": {
                    "main": item.get("weather", [{}])[0].get("main"),
                    "description": item.get("weather", [{}])[0].get("description"),
                    "icon": item.get("weather", [{}])[0].get("icon")
                },
                "wind": {
                    "speed": item.get("wind", {}).get("speed"),
                    "deg": item.get("wind", {}).get("deg")
                },
                "pop": item.get("pop", 0),  # Probability of precipitation
                "rain": item.get("rain", {}).get("3h", 0),
                "snow": item.get("snow", {}).get("3h", 0)
            })

        payload = {
            "location_name": f"{data.get('city', {}).get('name', '')}, {data.get('city', {}).get('country', '')}".strip(", "),
            "coords": {
                "lat": lat,
                "lon": lon
            },
            "timezone": data.get("city", {}).get("timezone", 0),
            "forecast": forecast_data,
            "raw": data
        }
        return jsonify(payload)

    except requests.exceptions.HTTPError as e:
        return jsonify({"error": "OpenWeather API error", "details": str(e)}), 502
    except Exception as e:
        return jsonify({"error": "Internal server error", "details": str(e)}), 500

# Endpoint to get saved locations
@app.route("/api/locations", methods=["GET"])
def get_saved_locations():
    """Get all saved locations"""
    locations = load_saved_locations()
    return jsonify({"locations": locations})

# Endpoint to save a location
@app.route("/api/locations", methods=["POST"])
def save_location():
    """Save a new location"""
    data = request.get_json()
    
    if not data or not data.get("name") or not data.get("lat") or not data.get("lon"):
        return jsonify({"error": "name, lat, and lon are required"}), 400

    locations = load_saved_locations()
    
    # Check if location already exists
    for loc in locations:
        if (loc.get("name") == data["name"] or 
            (loc.get("lat") == data["lat"] and loc.get("lon") == data["lon"])):
            return jsonify({"error": "Location already saved"}), 409

    # Add new location
    new_location = {
        "name": data["name"],
        "lat": data["lat"],
        "lon": data["lon"],
        "country": data.get("country", "")
    }
    
    locations.append(new_location)
    
    if save_locations(locations):
        return jsonify({"message": "Location saved successfully", "location": new_location}), 201
    else:
        return jsonify({"error": "Failed to save location"}), 500

# Endpoint to delete a saved location
@app.route("/api/locations", methods=["DELETE"])
def delete_location():
    """Delete a saved location"""
    data = request.get_json()
    
    if not data or not data.get("name"):
        return jsonify({"error": "name is required"}), 400

    locations = load_saved_locations()
    initial_count = len(locations)
    
    # Remove location by name
    locations = [loc for loc in locations if loc.get("name") != data["name"]]
    
    if len(locations) == initial_count:
        return jsonify({"error": "Location not found"}), 404
    
    if save_locations(locations):
        return jsonify({"message": "Location deleted successfully"}), 200
    else:
        return jsonify({"error": "Failed to delete location"}), 500

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)