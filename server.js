const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 10000;
const WEATHER_API_KEY = process.env.WEATHER_API_KEY;

// Middleware
app.use(cors({
    origin: '*', // Allow all origins in production
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
});

// Weather API configuration
const WEATHER_API_URL = 'http://api.weatherapi.com/v1';
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes cache
const cache = new Map();

// Helper function to fetch from WeatherAPI with caching
async function fetchWeatherData(endpoint, params) {
    const cacheKey = `${endpoint}${params}`;
    const cached = cache.get(cacheKey);
    
    // Return cached data if available and not expired
    if (cached && (Date.now() - cached.timestamp < CACHE_DURATION)) {
        console.log('Cache hit for:', endpoint);
        return cached.data;
    }
    
    const url = `${WEATHER_API_URL}${endpoint}?key=${WEATHER_API_KEY}${params}`;
    console.log('Fetching from WeatherAPI:', url);
    
    try {
        const response = await fetch(url);
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('WeatherAPI Error:', response.status, errorText);
            
            if (response.status === 400) {
                throw new Error('Invalid city name. Please check the city name and try again.');
            } else if (response.status === 401) {
                throw new Error('Invalid API key. Please check your WeatherAPI configuration.');
            } else if (response.status === 403) {
                throw new Error('API limit exceeded. Please try again later.');
            } else {
                throw new Error(`WeatherAPI error: ${response.status}`);
            }
        }
        
        const data = await response.json();
        
        // Cache the response
        cache.set(cacheKey, {
            data: data,
            timestamp: Date.now()
        });
        
        return data;
    } catch (error) {
        console.error('Weather API Error:', error.message);
        throw error;
    }
}

// ==================== API ENDPOINTS ====================

// 1. Current Weather Endpoint
app.get('/api/weather/current', async (req, res) => {
    try {
        const { city = 'London' } = req.query;
        
        if (!city || city.trim() === '') {
            return res.status(400).json({ 
                success: false,
                error: 'City name is required',
                message: 'Please provide a city name'
            });
        }
        
        console.log(`Fetching current weather for: ${city}`);
        const data = await fetchWeatherData('/current.json', `&q=${encodeURIComponent(city)}&aqi=yes`);
        
        res.json({
            success: true,
            data: data,
            timestamp: new Date().toISOString(),
            source: 'WeatherAPI.com'
        });
        
    } catch (error) {
        console.error('Error fetching current weather:', error.message);
        
        res.status(500).json({
            success: false,
            error: 'Failed to fetch current weather data',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// 2. Forecast Endpoint
app.get('/api/weather/forecast', async (req, res) => {
    try {
        const { city = 'London', days = 7 } = req.query;
        
        if (!city || city.trim() === '') {
            return res.status(400).json({ 
                success: false,
                error: 'City name is required',
                message: 'Please provide a city name'
            });
        }
        
        const daysNum = parseInt(days);
        if (isNaN(daysNum) || daysNum < 1 || daysNum > 10) {
            return res.status(400).json({
                success: false,
                error: 'Invalid days parameter',
                message: 'Days must be between 1 and 10'
            });
        }
        
        console.log(`Fetching ${daysNum}-day forecast for: ${city}`);
        const data = await fetchWeatherData('/forecast.json', `&q=${encodeURIComponent(city)}&days=${daysNum}`);
        
        res.json({
            success: true,
            data: data,
            timestamp: new Date().toISOString(),
            forecast_days: daysNum,
            source: 'WeatherAPI.com'
        });
        
    } catch (error) {
        console.error('Error fetching forecast:', error.message);
        
        res.status(500).json({
            success: false,
            error: 'Failed to fetch forecast data',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// 3. Astronomy Endpoint
app.get('/api/weather/astronomy', async (req, res) => {
    try {
        const { city = 'London', date } = req.query;
        
        if (!city || city.trim() === '') {
            return res.status(400).json({ 
                success: false,
                error: 'City name is required',
                message: 'Please provide a city name'
            });
        }
        
        const queryDate = date || new Date().toISOString().split('T')[0];
        console.log(`Fetching astronomy data for: ${city} on ${queryDate}`);
        
        const data = await fetchWeatherData('/astronomy.json', `&q=${encodeURIComponent(city)}&dt=${queryDate}`);
        
        res.json({
            success: true,
            data: data,
            timestamp: new Date().toISOString(),
            date: queryDate,
            source: 'WeatherAPI.com'
        });
        
    } catch (error) {
        console.error('Error fetching astronomy data:', error.message);
        
        res.status(500).json({
            success: false,
            error: 'Failed to fetch astronomy data',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// 4. Search/Autocomplete Endpoint
app.get('/api/weather/search', async (req, res) => {
    try {
        const { query } = req.query;
        
        if (!query || query.trim() === '') {
            return res.json({
                success: true,
                data: [],
                message: 'Please provide a search query',
                timestamp: new Date().toISOString()
            });
        }
        
        if (query.length < 2) {
            return res.json({
                success: true,
                data: [],
                message: 'Search query must be at least 2 characters',
                timestamp: new Date().toISOString()
            });
        }
        
        console.log(`Searching cities for: ${query}`);
        const data = await fetchWeatherData('/search.json', `&q=${encodeURIComponent(query)}`);
        
        res.json({
            success: true,
            data: data,
            count: data.length,
            timestamp: new Date().toISOString(),
            source: 'WeatherAPI.com'
        });
        
    } catch (error) {
        console.error('Error searching cities:', error.message);
        
        res.status(500).json({
            success: false,
            error: 'Failed to search cities',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// 5. Multiple Cities Weather (Batch Request)
app.get('/api/weather/batch', async (req, res) => {
    try {
        const { cities = 'London,Delhi,New York,Tokyo' } = req.query;
        const cityList = cities.split(',').map(city => city.trim()).filter(city => city);
        
        if (cityList.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No cities provided',
                message: 'Please provide at least one city'
            });
        }
        
        if (cityList.length > 5) {
            return res.status(400).json({
                success: false,
                error: 'Too many cities',
                message: 'Maximum 5 cities allowed per request'
            });
        }
        
        console.log(`Fetching batch weather for: ${cityList.join(', ')}`);
        
        const promises = cityList.map(city => 
            fetchWeatherData('/current.json', `&q=${encodeURIComponent(city)}`)
                .then(data => ({ city, data }))
                .catch(error => ({ city, error: error.message }))
        );
        
        const results = await Promise.all(promises);
        
        res.json({
            success: true,
            data: results,
            count: results.length,
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Error in batch request:', error.message);
        
        res.status(500).json({
            success: false,
            error: 'Failed to fetch batch weather data',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// 6. Weather by IP Location
app.get('/api/weather/ip', async (req, res) => {
    try {
        const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        console.log(`Fetching weather for IP: ${clientIp}`);
        
        const data = await fetchWeatherData('/ip.json', `&q=${clientIp}`);
        
        res.json({
            success: true,
            data: data,
            ip: clientIp,
            timestamp: new Date().toISOString(),
            source: 'WeatherAPI.com'
        });
        
    } catch (error) {
        console.error('Error fetching weather by IP:', error.message);
        
        // Fallback to default city
        const fallbackData = await fetchWeatherData('/current.json', '&q=London');
        
        res.json({
            success: true,
            data: fallbackData,
            message: 'Using fallback location (London)',
            timestamp: new Date().toISOString(),
            source: 'WeatherAPI.com'
        });
    }
});

// 7. Health Check Endpoint
app.get('/api/health', (req, res) => {
    const health = {
        status: 'OK',
        timestamp: new Date().toISOString(),
        service: 'Weather API Backend',
        version: '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        api_key_configured: !!WEATHER_API_KEY,
        cache_size: cache.size,
        endpoints: {
            current_weather: '/api/weather/current?city=London',
            forecast: '/api/weather/forecast?city=London&days=7',
            astronomy: '/api/weather/astronomy?city=London',
            search: '/api/weather/search?query=lon',
            batch: '/api/weather/batch?cities=London,Delhi,Tokyo',
            ip_location: '/api/weather/ip',
            health: '/api/health'
        }
    };
    
    res.json(health);
});

// 8. Clear Cache Endpoint (Admin)
app.delete('/api/cache', (req, res) => {
    try {
        const { secret } = req.query;
        
        if (secret !== process.env.ADMIN_SECRET) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized',
                message: 'Invalid secret key'
            });
        }
        
        const cacheSize = cache.size;
        cache.clear();
        
        res.json({
            success: true,
            message: `Cache cleared successfully`,
            cleared_items: cacheSize,
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Error clearing cache:', error.message);
        
        res.status(500).json({
            success: false,
            error: 'Failed to clear cache',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// 9. Weather Statistics
app.get('/api/stats', (req, res) => {
    const stats = {
        timestamp: new Date().toISOString(),
        cache: {
            size: cache.size,
            keys: Array.from(cache.keys())
        },
        requests: {
            total: req.app.get('requestCount') || 0
        },
        system: {
            node_version: process.version,
            platform: process.platform,
            memory: process.memoryUsage(),
            uptime: process.uptime()
        }
    };
    
    res.json({
        success: true,
        data: stats,
        timestamp: new Date().toISOString()
    });
});

// ==================== ROOT ENDPOINTS ====================

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        message: '🌤️ Weather API Backend is running!',
        service: 'Weather API Service',
        version: '1.0.0',
        status: 'Operational',
        timestamp: new Date().toISOString(),
        documentation: 'Available endpoints:',
        endpoints: {
            api: {
                current_weather: '/api/weather/current?city=London',
                forecast: '/api/weather/forecast?city=London&days=7',
                astronomy: '/api/weather/astronomy?city=London',
                search: '/api/weather/search?query=lon',
                batch: '/api/weather/batch?cities=London,Delhi,Tokyo',
                ip_location: '/api/weather/ip',
                health: '/api/health',
                stats: '/api/stats'
            },
            info: {
                homepage: '/',
                status: '/status',
                docs: 'https://github.com/your-username/weather-api-backend'
            }
        },
        support: {
            email: 'support@example.com',
            issues: 'https://github.com/your-username/weather-api-backend/issues'
        }
    });
});

// Status endpoint
app.get('/status', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// ==================== ERROR HANDLING ====================

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: 'Endpoint not found',
        message: `Cannot ${req.method} ${req.url}`,
        timestamp: new Date().toISOString(),
        available_endpoints: [
            'GET /api/weather/current?city=London',
            'GET /api/weather/forecast?city=London&days=7',
            'GET /api/weather/astronomy?city=London',
            'GET /api/weather/search?query=lon',
            'GET /api/health',
            'GET /'
        ]
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Global Error Handler:', err);
    
    res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong',
        timestamp: new Date().toISOString()
    });
});

// ==================== START SERVER ====================

// Request count middleware (add at the beginning)
let requestCount = 0;
app.use((req, res, next) => {
    requestCount++;
    req.app.set('requestCount', requestCount);
    next();
});

// Start server
app.listen(PORT, () => {
    console.log(`
    🚀 ============================================
    🚀 Weather API Backend Started Successfully!
    🚀 ============================================
    
    📍 Server Information:
       Port: ${PORT}
       Environment: ${process.env.NODE_ENV || 'development'}
       WeatherAPI Key: ${WEATHER_API_KEY ? 'Configured ✓' : 'Missing ✗'}
       Time: ${new Date().toISOString()}
    
    🌤️ Available Endpoints:
       1. GET  /api/weather/current?city=London
       2. GET  /api/weather/forecast?city=London&days=7
       3. GET  /api/weather/astronomy?city=London
       4. GET  /api/weather/search?query=lon
       5. GET  /api/weather/batch?cities=London,Delhi
       6. GET  /api/weather/ip
       7. GET  /api/health
       8. GET  /api/stats
       9. GET  / (Root endpoint)
    
    🔧 Debug Information:
       - Cache enabled: Yes (5 minutes)
       - CORS enabled: Yes (All origins)
       - Request logging: Enabled
       - Error handling: Comprehensive
    
    📊 Test URLs:
       Health Check: http://localhost:${PORT}/api/health
       Current Weather: http://localhost:${PORT}/api/weather/current?city=Delhi
       Search Cities: http://localhost:${PORT}/api/weather/search?query=mum
       
    ⚠️  Important Notes:
       - Make sure WEATHER_API_KEY is set in environment variables
       - Free WeatherAPI plan has 1,000,000 calls/month limit
       - Cache helps reduce API calls
       
    ✅ Server is ready to accept requests!
    `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM signal received: closing HTTP server');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT signal received: closing HTTP server');
    process.exit(0);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    process.exit(1);
});

module.exports = app; // For testing purposes
