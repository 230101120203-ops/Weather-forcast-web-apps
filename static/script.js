// DOM Elements
const weatherCard = document.getElementById('weather-card');
const loadingEl = document.getElementById('loading');
const contentEl = document.getElementById('content');
const errorEl = document.getElementById('error');
const locationEl = document.getElementById('location');
const tempEl = document.getElementById('temp');
const descEl = document.getElementById('desc');
const feelsEl = document.getElementById('feels');
const humidityEl = document.getElementById('humidity');
const windEl = document.getElementById('wind');
const pressureEl = document.getElementById('pressure');
const precipitationEl = document.getElementById('precipitation');
const iconEl = document.getElementById('icon');
const unitsEl = document.getElementById('units');
const refreshBtn = document.getElementById('refreshBtn');
const saveBtn = document.getElementById('saveBtn');
const showForecastBtn = document.getElementById('showForecastBtn');
const lastUpdatedEl = document.getElementById('last-updated');
const searchInput = document.getElementById('search-input');
const searchButton = document.getElementById('search-button');
const savedLocationsList = document.getElementById('saved-locations-list');
const forecastCard = document.getElementById('forecast-card');
const closeForecastBtn = document.getElementById('closeForecastBtn');
const forecastContent = document.getElementById('forecast-content');
const currentDateEl = document.getElementById('current-date');

// App State
let currentLocation = null;
let savedLocations = [];
let currentForecast = null;

// Initialize the app
async function init() {
    // Load saved locations
    await loadSavedLocations();
    
    // Set up event listeners
    unitsEl.addEventListener('change', () => {
        if (currentForecast) {
            fetchForecast();
        } else {
            fetchWeather();
        }
    });
    
    refreshBtn.addEventListener('click', () => {
        fetchWeather();
    });
    
    saveBtn.addEventListener('click', saveCurrentLocation);
    showForecastBtn.addEventListener('click', showForecast);
    closeForecastBtn.addEventListener('click', hideForecast);
    
    searchButton.addEventListener('click', searchLocation);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') searchLocation();
    });
    
    // Update current date
    updateCurrentDate();
    
    // Try to get user's location
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            position => {
                const { latitude, longitude } = position.coords;
                currentLocation = { lat: latitude, lon: longitude };
                fetchWeather();
            },
            error => {
                showError('Location access denied. Please search for a city or enable location services.');
                // Show default location (New York)
                searchLocationByName('New York');
            }
        );
    } else {
        showError('Geolocation is not supported by this browser.');
        // Show default location (New York)
        searchLocationByName('New York');
    }
}

// Update current date display
function updateCurrentDate() {
    const now = new Date();
    const options = { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    };
    currentDateEl.textContent = now.toLocaleDateString('en-US', options);
}

// Fetch weather data by coordinates
async function fetchWeather() {
    if (!currentLocation) return;
    
    showLoading();
    
    try {
        const units = unitsEl.value;
        const url = `/api/weather?lat=${currentLocation.lat}&lon=${currentLocation.lon}&units=${units}`;
        
        const response = await fetch(url);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || `Weather data not available (${response.status})`);
        }
        
        const data = await response.json();
        displayWeather(data);
        updateLastUpdated();
    } catch (error) {
        showError(`Failed to fetch weather data: ${error.message}`);
    }
}

// Fetch 5-day forecast
async function fetchForecast() {
    if (!currentLocation) return;
    
    showLoading();
    
    try {
        const units = unitsEl.value;
        const url = `/api/weather/forecast?lat=${currentLocation.lat}&lon=${currentLocation.lon}&units=${units}`;
        
        const response = await fetch(url);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || `Forecast data not available (${response.status})`);
        }
        
        const data = await response.json();
        currentForecast = data;
        displayFullForecast(data);
        updateLastUpdated();
    } catch (error) {
        showError(`Failed to fetch forecast: ${error.message}`);
    }
}

// Search for a location
function searchLocation() {
    const query = searchInput.value.trim();
    if (!query) return;
    
    searchLocationByName(query);
}

// Search location by name
async function searchLocationByName(city) {
    showLoading();
    
    try {
        const units = unitsEl.value;
        const url = `/api/weather/search?q=${encodeURIComponent(city)}&units=${units}`;
        
        const response = await fetch(url);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || `City not found (${response.status})`);
        }
        
        const data = await response.json();
        currentLocation = {
            lat: data.coords.lat,
            lon: data.coords.lon
        };
        
        displayWeather(data);
        updateLastUpdated();
        searchInput.value = ''; // Clear search input
    } catch (error) {
        showError(`Failed to find city: ${error.message}`);
    }
}

// Display weather data
function displayWeather(data) {
    const units = unitsEl.value;
    const tempUnit = units === 'metric' ? '°C' : '°F';
    const speedUnit = units === 'metric' ? 'm/s' : 'mph';
    
    locationEl.textContent = data.location_name;
    tempEl.textContent = `${Math.round(data.temp.current)}${tempUnit}`;
    descEl.textContent = data.weather.description;
    feelsEl.textContent = `Feels like: ${Math.round(data.temp.feels_like)}${tempUnit}`;
    humidityEl.textContent = `Humidity: ${data.temp.humidity}%`;
    windEl.textContent = `${data.wind.speed} ${speedUnit}`;
    pressureEl.textContent = `${data.temp.pressure} hPa`;
    precipitationEl.textContent = '0%'; // Current weather doesn't include precipitation probability
    iconEl.src = `https://openweathermap.org/img/wn/${data.weather.icon}@2x.png`;
    iconEl.alt = data.weather.description;
    
    showContent();
    hideForecast();
}

// Show forecast modal
function showForecast() {
    if (currentForecast) {
        // Switch back to current weather
        currentForecast = null;
        fetchWeather();
        showForecastBtn.textContent = '5-Day Forecast';
    } else {
        // Show 5-day forecast
        fetchForecast();
        showForecastBtn.textContent = 'Current Weather';
    }
}

// Display full 5-day forecast
function displayFullForecast(data) {
    if (!data) return;
    
    forecastContent.innerHTML = '';
    
    // Group forecasts by day
    const dailyForecasts = {};
    data.forecast.forEach(item => {
        const date = new Date(item.dt * 1000);
        const dateKey = date.toDateString();
        
        if (!dailyForecasts[dateKey]) {
            dailyForecasts[dateKey] = [];
        }
        dailyForecasts[dateKey].push(item);
    });
    
    // Create forecast items for each day
    Object.keys(dailyForecasts).forEach(dateKey => {
        const forecasts = dailyForecasts[dateKey];
        const date = new Date(dateKey);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        let dayLabel;
        if (date.getTime() === today.getTime()) {
            dayLabel = 'Today';
        } else if (date.getTime() === today.getTime() + 86400000) {
            dayLabel = 'Tomorrow';
        } else {
            dayLabel = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        }
        
        // Calculate day statistics
        const temps = forecasts.map(f => f.temp);
        const minTemp = Math.min(...temps);
        const maxTemp = Math.max(...temps);
        const mainWeather = forecasts[Math.floor(forecasts.length / 2)].weather;
        
        const units = unitsEl.value;
        const tempUnit = units === 'metric' ? '°C' : '°F';
        
        const forecastItem = document.createElement('div');
        forecastItem.className = 'forecast-item';
        forecastItem.innerHTML = `
            <div class="forecast-date">${dayLabel}</div>
            <img class="forecast-icon" src="https://openweathermap.org/img/wn/${mainWeather.icon}.png" alt="${mainWeather.description}" />
            <div class="forecast-temp">${Math.round(maxTemp)}${tempUnit}</div>
            <div class="forecast-desc">${mainWeather.description}</div>
            <div class="forecast-details">
                Min: ${Math.round(minTemp)}${tempUnit}<br>
                Precip: ${Math.round(Math.max(...forecasts.map(f => f.pop)) * 100)}%
            </div>
        `;
        
        forecastContent.appendChild(forecastItem);
    });
    
    forecastCard.classList.remove('hidden');
    showContent();
}

// Hide forecast modal
function hideForecast() {
    forecastCard.classList.add('hidden');
    showForecastBtn.textContent = '5-Day Forecast';
    currentForecast = null;
}

// Load saved locations from backend
async function loadSavedLocations() {
    try {
        const response = await fetch('/api/locations');
        if (response.ok) {
            const data = await response.json();
            savedLocations = data.locations;
            renderSavedLocations();
        }
    } catch (error) {
        console.error('Failed to load saved locations:', error);
    }
}

// Save current location to backend
async function saveCurrentLocation() {
    if (!currentLocation || !locationEl.textContent) {
        showError('No location to save');
        return;
    }
    
    const locationData = {
        name: locationEl.textContent,
        lat: currentLocation.lat,
        lon: currentLocation.lon,
        country: locationEl.textContent.split(', ').pop() || ''
    };
    
    try {
        const response = await fetch('/api/locations', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(locationData)
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to save location');
        }
        
        await loadSavedLocations(); // Reload saved locations
        
        // Show confirmation
        const originalText = saveBtn.textContent;
        saveBtn.textContent = 'Saved!';
        setTimeout(() => {
            saveBtn.textContent = originalText;
        }, 2000);
    } catch (error) {
        showError(`Failed to save location: ${error.message}`);
    }
}

// Delete a saved location
async function deleteLocation(locationName) {
    try {
        const response = await fetch('/api/locations', {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ name: locationName })
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to delete location');
        }
        
        await loadSavedLocations(); // Reload saved locations
    } catch (error) {
        showError(`Failed to delete location: ${error.message}`);
    }
}

// Render saved locations
function renderSavedLocations() {
    if (savedLocations.length === 0) {
        savedLocationsList.innerHTML = '<div class="muted">No saved locations yet</div>';
        return;
    }
    
    savedLocationsList.innerHTML = savedLocations
        .map(location => `
            <div class="saved-location-item">
                <div class="saved-location-name">${location.name}</div>
                <div>
                    <button class="delete-btn" data-name="${location.name}">Delete</button>
                </div>
            </div>
        `)
        .join('');
    
    // Add event listeners to delete buttons
    document.querySelectorAll('.delete-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            const locationName = button.getAttribute('data-name');
            deleteLocation(locationName);
        });
    });
    
    // Add event listeners to location items
    document.querySelectorAll('.saved-location-item').forEach(item => {
        item.addEventListener('click', (e) => {
            if (!e.target.classList.contains('delete-btn')) {
                const locationName = item.querySelector('.saved-location-name').textContent;
                const location = savedLocations.find(loc => loc.name === locationName);
                if (location) {
                    currentLocation = { lat: location.lat, lon: location.lon };
                    fetchWeather();
                }
            }
        });
    });
}

// Update last updated timestamp
function updateLastUpdated() {
    const now = new Date();
    lastUpdatedEl.textContent = `Last updated: ${now.toLocaleTimeString()}`;
}

// UI state functions
function showLoading() {
    loadingEl.classList.remove('hidden');
    contentEl.classList.add('hidden');
    errorEl.classList.add('hidden');
}

function showContent() {
    loadingEl.classList.add('hidden');
    contentEl.classList.remove('hidden');
    errorEl.classList.add('hidden');
}

function showError(message) {
    loadingEl.classList.add('hidden');
    contentEl.classList.add('hidden');
    errorEl.textContent = message;
    errorEl.classList.remove('hidden');
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', init);