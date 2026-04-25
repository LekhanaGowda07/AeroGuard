// =========================================================================
// AeroGuard Main App Logic - Real API Integration
// =========================================================================

document.addEventListener('DOMContentLoaded', () => {

    const API_KEY = 'eab635b852a0ddb7a601a3e1463d6bee';
    
    /* --- 1. Date & Time --- */
    const updateTime = () => {
        const now = new Date();
        document.getElementById('current-date').textContent = now.toLocaleDateString('en-US', {
            weekday: 'short', month: 'short', day: 'numeric'
        });
        document.getElementById('current-time').textContent = now.toLocaleTimeString('en-US', {
            hour: '2-digit', minute: '2-digit'
        });
    };
    setInterval(updateTime, 1000);
    updateTime();

    /* --- 2. Dark Mode Toggle --- */
    const themeToggle = document.getElementById('theme-toggle');
    const htmlEl = document.documentElement;
    const themeIcon = document.getElementById('theme-icon');

    // Safe LocalStorage wrapper to prevent strict browser privacy features causing fatal crashes on file:/// URLs
    const getStorage = (key) => { try { return localStorage.getItem(key); } catch(e) { return null; } };
    const setStorage = (key, val) => { try { localStorage.setItem(key, val); } catch(e) {} };

    const savedTheme = getStorage('theme');
    if (savedTheme === 'dark') {
        htmlEl.classList.add('dark');
        themeIcon.classList.replace('ph-moon', 'ph-sun');
    }

    themeToggle.addEventListener('click', () => {
        const isDark = htmlEl.classList.toggle('dark');
        if (isDark) {
            themeIcon.classList.replace('ph-moon', 'ph-sun');
            setStorage('theme', 'dark');
        } else {
            themeIcon.classList.replace('ph-sun', 'ph-moon');
            setStorage('theme', 'light');
        }
        if(window.aqiChart) updateChartTheme(isDark);
    });

    /* --- 2b. Global State & Permissions Warning --- */
    if (getStorage('theme') === null && localStorage.length === 0) {
        console.warn("Tracking Prevention may be blocking localStorage. Data will reset on refresh.");
    }

    // Persisted User Login
    const savedUser = getStorage('user_name');
    if (savedUser) {
        document.querySelectorAll('.top-profile span').forEach(el => el.textContent = savedUser.split(' ')[0]);
        document.querySelectorAll('.profile-module h3, #profile-dropdown h4').forEach(el => el.textContent = savedUser);
        document.querySelectorAll('.profile-module p, #profile-dropdown p').forEach(el => el.textContent = "Premium Member");
        const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(savedUser)}&background=0ea5e9&color=fff`;
        document.querySelectorAll('.avatar-sm, .avatar-lg').forEach(img => img.src = avatarUrl);
        // Change sign-in button to Sign Out
        document.querySelectorAll('.profile-module button, #profile-dropdown button').forEach(btn => {
            btn.textContent = "Sign Out";
            btn.classList.add('sign-out-btn');
            btn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                setStorage('user_name', '');
                window.location.reload();
            };
        });
    }

    // Persisted Locations
    let savedLocations = JSON.parse(getStorage('locations') || '["New York", "Tokyo", "Delhi"]');
    
    const renderLocations = () => {
        const sidebarList = document.getElementById('sidebar-loc-list');
        const pageGrid = document.getElementById('page-loc-grid');
        if(!sidebarList || !pageGrid) return;
        
        sidebarList.innerHTML = '';
        pageGrid.innerHTML = '';

        savedLocations.forEach((city, index) => {
            // Sidebar Template
            const li = document.createElement('li');
            li.innerHTML = `
                <div style="flex:1" onclick="document.querySelector('.nav-links a[data-target=\\'view-dashboard\\']').click(); document.getElementById('location-search').value='${city}'; window.searchCity('${city}');">
                    <h4>${city}</h4>
                </div>
                <div style="display:flex; gap:8px;">
                    <i class="ph ph-pencil-simple" onclick="window.editLocation(${index})" title="Edit"></i>
                    <i class="ph ph-trash" onclick="window.deleteLocation(${index})" title="Delete" style="color:var(--aqi-red)"></i>
                </div>
            `;
            sidebarList.appendChild(li);

            // Page Grid Template
            const card = document.createElement('div');
            card.className = 'loc-card glass-panel safe-bg border-safe';
            card.style.cursor = 'default'; // Disable whole-card click so icons work
            card.innerHTML = `
                <div class="loc-card-top">
                    <h3>${city}</h3>
                    <div class="loc-badge safe-text" id="loc-badge-${index}">Check AQI</div>
                </div>
                <div class="loc-card-body" onclick="document.querySelector('.nav-links a[data-target=\\'view-dashboard\\']').click(); document.getElementById('location-search').value='${city}'; window.searchCity('${city}');" style="cursor:pointer">
                    <h2 class="safe-text" id="loc-value-${index}">-- AQI</h2>
                    <p class="text-sm color-muted">Launch Dashboard</p>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:12px; margin-top:16px;">
                    <button class="icon-btn" onclick="window.editLocation(${index})"><i class="ph ph-pencil-simple"></i></button>
                    <button class="icon-btn" onclick="window.deleteLocation(${index})"><i class="ph ph-trash" style="color:var(--aqi-red)"></i></button>
                </div>
            `;
            pageGrid.appendChild(card);
            
            // Asynchronously fetch actual AQI for the cards
            fetchLiveAqiForCard(city, index);
        });
    };

    const fetchLiveAqiForCard = async (city, index) => {
        try {
            // Fuzzy search coordinates
            let fuzzyRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
            let fuzzyData = await fuzzyRes.json();
            if(fuzzyData.results && fuzzyData.results.length > 0) {
                const lat = fuzzyData.results[0].latitude;
                const lon = fuzzyData.results[0].longitude;
                // Fetch actual API
                const aqiRes = await fetch(`https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`);
                const aqiData = await aqiRes.json();
                if(aqiData.list && aqiData.list.length > 0) {
                    const usAqi = calcUsAqi(aqiData.list[0].components.pm2_5);
                    const aqiInfo = getAqiColor(usAqi);
                    
                    const elVal = document.getElementById(`loc-value-${index}`);
                    const elBadge = document.getElementById(`loc-badge-${index}`);
                    if(elVal && elBadge) {
                        elVal.textContent = `${usAqi} AQI`;
                        elVal.style.color = aqiInfo.hex;
                        elVal.className = '';
                        elBadge.textContent = aqiInfo.label;
                        elBadge.style.color = aqiInfo.hex;
                        elBadge.className = 'loc-badge';
                        elBadge.parentElement.parentElement.style.backgroundColor = `rgba(${aqiInfo.r}, ${aqiInfo.g}, ${aqiInfo.b}, 0.05)`;
                        elBadge.parentElement.parentElement.style.borderColor = `rgba(${aqiInfo.r}, ${aqiInfo.g}, ${aqiInfo.b}, 0.2)`;
                    }
                }
            }
        } catch(e) { } // Silently fail background fetches
    };

    window.openLocModal = (editIndex = -1) => {
        const modal = document.getElementById('loc-modal');
        const input = document.getElementById('loc-input-name');
        const title = document.getElementById('loc-modal-title');
        const indexField = document.getElementById('loc-edit-index');
        
        indexField.value = editIndex;
        if(editIndex >= 0) {
            title.textContent = "Edit Location";
            input.value = savedLocations[editIndex];
        } else {
            title.textContent = "Add Location";
            input.value = "";
        }
        modal.classList.add('active');
        setTimeout(() => input.focus(), 100);
    };

    window.editLocation = (index) => {
        window.openLocModal(index);
    };

    window.deleteLocation = (index) => {
        if(confirm(`Remove ${savedLocations[index]} from saved locations?`)) {
            savedLocations.splice(index, 1);
            setStorage('locations', JSON.stringify(savedLocations));
            renderLocations();
        }
    };

    document.getElementById('loc-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const city = document.getElementById('loc-input-name').value.trim();
        if(!city) return;
        
        const idx = parseInt(document.getElementById('loc-edit-index').value);
        if(idx >= 0) {
            savedLocations[idx] = city;
        } else {
            savedLocations.push(city);
        }
        setStorage('locations', JSON.stringify(savedLocations));
        document.getElementById('loc-modal').classList.remove('active');
        renderLocations();
    });

    // Initial render
    renderLocations();


    /* --- 3. SPA View Switching Logic --- */
    const navLinks = document.querySelectorAll('.nav-links a');
    const aboutNav = document.querySelectorAll('.about-nav a');
    const allNavLinks = [...navLinks, ...aboutNav];
    const views = document.querySelectorAll('.app-view');

    allNavLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('data-target');
            if(!targetId) return;

            allNavLinks.forEach(n => n.parentElement.classList.remove('active'));
            link.parentElement.classList.add('active');

            views.forEach(view => view.classList.remove('active'));
            document.getElementById(targetId).classList.add('active');
            
            // Re-render chart if switching to dashboard
            if(targetId === 'view-dashboard' && window.aqiChart) {
                window.aqiChart.update();
            }
        });
    });
    
    // Close dropdowns if clicking outside
    document.addEventListener('click', (e) => {
        if(!e.target.closest('.nav-dropdown-container')) {
            document.querySelectorAll('.dropdown-menu').forEach(menu => menu.classList.remove('show'));
        }
    });

    /* --- 3b. Health Tab Switching Logic --- */
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabPanels = document.querySelectorAll('.tab-panel');

    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            tabButtons.forEach(b => b.classList.remove('active'));
            tabPanels.forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(btn.getAttribute('data-target')).classList.add('active');
        });
    });

    /* --- 4. Core AQI and UI Engine --- */
    
    const getAqiColor = (aqi) => {
        if(aqi <= 50) return { r:16, g:185, b:129, hex: '#10b981', label: 'Good' }; // Green
        if(aqi <= 100) return { r:245, g:158, b:11, hex: '#f59e0b', label: 'Moderate' }; // Yellow
        if(aqi <= 150) return { r:249, g:115, b:22, hex: '#f97316', label: 'Unhealthy for Sensitive' }; // Orange
        if(aqi <= 200) return { r:239, g:68, b:68, hex: '#ef4444', label: 'Unhealthy' }; // Red
        if(aqi <= 300) return { r:139, g:92, b:246, hex: '#8b5cf6', label: 'Very Unhealthy' }; // Purple
        return { r:131, g:24, b:67, hex: '#831843', label: 'Hazardous' }; // Maroon
    };

    // US EPA standard AQI mapping from PM2.5
    const calcUsAqi = (pm25) => {
        if (pm25 <= 12.0) return Math.round((50 / 12.0) * pm25);
        if (pm25 <= 35.4) return Math.round(((100 - 51) / (35.4 - 12.1)) * (pm25 - 12.1) + 51);
        if (pm25 <= 55.4) return Math.round(((150 - 101) / (55.4 - 35.5)) * (pm25 - 35.5) + 101);
        if (pm25 <= 150.4) return Math.round(((200 - 151) / (150.4 - 55.5)) * (pm25 - 55.5) + 151);
        if (pm25 <= 250.4) return Math.round(((300 - 201) / (250.4 - 150.5)) * (pm25 - 150.5) + 201);
        if (pm25 <= 350.4) return Math.round(((400 - 301) / (350.4 - 250.5)) * (pm25 - 250.5) + 301);
        return Math.round(((500 - 401) / (500.4 - 350.5)) * (pm25 - 350.5) + 401);
    };

    const updateDashboardUI = (aqi, pollutants, weather) => {
        const aqiInfo = getAqiColor(aqi);

        // Update Gauge Value
        const gaugeValEl = document.getElementById('main-aqi-value');
        gaugeValEl.textContent = aqi;

        // Badge
        const badge = document.getElementById('aqi-status-badge');
        badge.textContent = aqiInfo.label;
        badge.style.color = aqiInfo.hex;
        badge.style.backgroundColor = `rgba(${aqiInfo.r}, ${aqiInfo.g}, ${aqiInfo.b}, 0.15)`;
        badge.style.borderColor = aqiInfo.hex;

        // Gauge Styling
        const gaugeContainer = document.getElementById('main-aqi-gauge');
        let percentage = Math.min((aqi / 500) * 100, 100);
        let degrees = (percentage / 100) * 360;
        gaugeContainer.style.background = `conic-gradient(
            ${aqiInfo.hex} 0deg,
            ${aqiInfo.hex} ${degrees}deg,
            var(--text-muted) ${degrees}deg,
            var(--text-muted) 360deg
        )`;
        gaugeContainer.style.boxShadow = `0 0 30px rgba(${aqiInfo.r}, ${aqiInfo.g}, ${aqiInfo.b}, 0.4)`;

        gaugeValEl.style.background = `linear-gradient(to right, ${aqiInfo.hex}, var(--text-main))`;
        gaugeValEl.style.webkitBackgroundClip = 'text';

        // Update Weather Widget
        if(weather) {
            document.getElementById('current-temp').textContent = Math.round(weather.main.temp);
            document.getElementById('humidity-val').textContent = `${weather.main.humidity}%`;
            document.getElementById('wind-val').textContent = `${Math.round(weather.wind.speed * 3.6)} km/h`;
        }

        // Update Messages
        updateInsights(aqi);

        // Update Pollutants Grid
        if(pollutants) {
            updatePollutantUI('pm25', pollutants.pm2_5, 250);
            updatePollutantUI('pm10', pollutants.pm10, 430);
            updatePollutantUI('no2', pollutants.no2, 200);
            updatePollutantUI('so2', pollutants.so2, 80);
            updatePollutantUI('o3', pollutants.o3, 200);
            updatePollutantUI('co', pollutants.co, 1000);
        }
    };

    const updatePollutantUI = (id, val, maxVal) => {
        val = val || 0;
        document.getElementById(`pol-${id}`).textContent = val.toFixed(1);
        const fillBar = document.querySelector(`.pollutant-card[data-pol="${id}"] .fill`);
        
        let percentage = Math.min((val / maxVal) * 100, 100);
        fillBar.style.width = `${percentage}%`;

        let color = '#10b981';
        if(percentage > 30) color = '#f59e0b';
        if(percentage > 60) color = '#ef4444';
        fillBar.style.background = color;
    };

    const updateInsights = (aqi) => {
        const brief = document.getElementById('aqi-brief-message');
        const aiInsight = document.querySelector('#dynamic-insight p');
        const aiIcon = document.querySelector('#dynamic-insight i');

        aiIcon.className = "ph-fill ph-sparkle";
        aiIcon.style.color = "#8b5cf6"; 

        if(aqi <= 50) {
            brief.textContent = "Air quality is satisfactory, and air pollution poses little or no risk.";
            aiInsight.textContent = "Perfect conditions outside! Open your windows to let fresh air in. It's a great time for outdoor exercise.";
            aiIcon.className = "ph-fill ph-leaf";
            aiIcon.style.color = "#10b981";
        } 
        else if (aqi <= 100) {
            brief.textContent = "Air quality is acceptable; however, there may be a moderate health concern.";
            aiInsight.textContent = "Overall good conditions. Sensitive individuals should consider limiting prolonged outdoor exertion.";
        }
        else if (aqi <= 150) {
            brief.textContent = "Members of sensitive groups may experience health effects.";
            aiInsight.textContent = "PM2.5 levels are elevated. Keep windows closed during peak traffic hours. Asthmatics should carry inhalers.";
            aiIcon.className = "ph-fill ph-warning-circle";
            aiIcon.style.color = "#f97316";
        }
        else {
            brief.textContent = "Everyone may begin to experience health effects; members of sensitive groups may experience more serious health effects.";
            aiInsight.textContent = "Dangerously high pollution detected. Stay indoors, run air purifiers, and wear N95 masks if you must go outside.";
            aiIcon.className = "ph-fill ph-warning-octagon";
            aiIcon.style.color = "#ef4444";
        }
    };

    /* --- 5. Chart.js Initialization --- */
    const ctx = document.getElementById('aqiTrendChart').getContext('2d');
    
    // We initialize an empty chart, and we update it with historical data later
    window.aqiChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'PM2.5 Trend',
                data: [],
                borderColor: '#0ea5e9',
                backgroundColor: 'rgba(14, 165, 233, 0.1)',
                borderWidth: 2,
                pointRadius: 2,
                pointHoverRadius: 6,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    titleColor: '#fff',
                    bodyColor: '#fff',
                    padding: 12,
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
                    grid: { display: false, drawBorder: false },
                    ticks: { maxTicksLimit: 8, color: '#64748b' }
                },
                y: {
                    grid: { color: 'rgba(0, 0, 0, 0.05)', drawBorder: false },
                    ticks: { color: '#64748b' }
                }
            }
        }
    });

    const updateChartTheme = (isDark) => {
        const gridColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';
        const tickColor = isDark ? '#94a3b8' : '#64748b';
        window.aqiChart.options.scales.x.ticks.color = tickColor;
        window.aqiChart.options.scales.y.ticks.color = tickColor;
        window.aqiChart.options.scales.y.grid.color = gridColor;
        window.aqiChart.update();
    };

    if(savedTheme === 'dark') updateChartTheme(true);

    // Login Form Logic
    document.getElementById('auth-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('auth-name').value;
        if(name) {
            setStorage('user_name', name);
            window.location.reload();
        }
    });

    /* --- 6. Real API Fetching Logic --- */

    const fetchAirQuality = async (lat, lon, cityName) => {
        try {
            document.getElementById('display-location').textContent = cityName;
            
            // 1. Fetch Current Weather
            const weatherRes = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
            const weatherData = await weatherRes.json();
            if(weatherData.cod && weatherData.cod != 200) throw new Error("Weather Error: " + weatherData.message);

            // 2. Fetch Current Air Pollution
            const aqiRes = await fetch(`https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`);
            const aqiData = await aqiRes.json();
            if(!aqiData.list || aqiData.list.length === 0) throw new Error("AQI Data missing from OpenWeatherMap");

            // 3. Fetch Historical Air Pollution (for Chart)
            const end = Math.floor(Date.now() / 1000);
            const start = end - (24 * 60 * 60); // 24 hours ago
            
            let histData = { list: [] };
            try {
                const histRes = await fetch(`https://api.openweathermap.org/data/2.5/air_pollution/history?lat=${lat}&lon=${lon}&start=${start}&end=${end}&appid=${API_KEY}`);
                histData = await histRes.json();
            } catch(e) {
                console.warn("History fetch failed, skipping chart update.", e);
            }

            // Setup UI Data
            const components = aqiData.list[0].components;
            const usAqi = calcUsAqi(components.pm2_5);
            updateDashboardUI(usAqi, components, weatherData);

            // Setup Chart Data
            if(histData.list && histData.list.length > 0) {
                const labels = [];
                const data = [];
                for(let i=0; i<histData.list.length; i++) {
                    let item = histData.list[i];
                    let date = new Date(item.dt * 1000);
                    labels.push(`${date.getHours()}:00`);
                    data.push(calcUsAqi(item.components.pm2_5));
                }
                
                window.aqiChart.data.labels = labels;
                window.aqiChart.data.datasets[0].data = data;
                window.aqiChart.update();
            } else {
                // Clear chart
                window.aqiChart.data.labels = [];
                window.aqiChart.data.datasets[0].data = [];
                window.aqiChart.update();
            }

        } catch (error) {
            console.error("Error fetching data:", error);
            alert(`Could not load data: ${error.message}`);
        }
    };

    window.searchCity = async (city) => {
        try {
            // Try Strict Geocoding
            let geoRes = await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${city}&limit=1&appid=${API_KEY}`);
            let geoData = await geoRes.json();
            
            // Fallback to Fuzzy Geocoding (Open-Meteo) if strict fails
            if(!geoData || geoData.length === 0) {
                let fuzzyRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
                let fuzzyData = await fuzzyRes.json();
                
                if(fuzzyData.results && fuzzyData.results.length > 0) {
                    geoData = [{
                        lat: fuzzyData.results[0].latitude,
                        lon: fuzzyData.results[0].longitude,
                        name: fuzzyData.results[0].name,
                        state: fuzzyData.results[0].admin1 || ''
                    }];
                } else {
                    // Final attempt: strip last character (fixes "dharward" -> "dharwar")
                    let choppedCity = city.slice(0, -1);
                    if (choppedCity.length >= 3) {
                        let fRes2 = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(choppedCity)}&count=1&language=en&format=json`);
                        let fData2 = await fRes2.json();
                        if(fData2.results && fData2.results.length > 0) {
                            geoData = [{
                                lat: fData2.results[0].latitude,
                                lon: fData2.results[0].longitude,
                                name: fData2.results[0].name,
                                state: fData2.results[0].admin1 || ''
                            }];
                        }
                    }
                }
            }

            if(geoData && geoData.length > 0) {
                const lat = geoData[0].lat;
                const lon = geoData[0].lon;
                const name = geoData[0].name + (geoData[0].state ? `, ${geoData[0].state}` : '');
                fetchAirQuality(lat, lon, name);
            } else {
                alert("City not found. Please check spelling.");
            }
        } catch (error) {
            console.error("Geocoding error:", error);
            alert("Error locating city.");
        }
    };

    /* --- 7. Controls Logic --- */
    document.getElementById('location-search').addEventListener('keypress', (e) => {
        if(e.key === 'Enter') {
            const newLoc = e.target.value.trim();
            if(newLoc) window.searchCity(newLoc);
        }
    });

    document.getElementById('detect-location-btn').addEventListener('click', () => {
        const fallbackIPLoc = async () => {
            try {
                const res = await fetch('https://ipapi.co/json/');
                const data = await res.json();
                if(data.latitude && data.longitude) {
                    fetchAirQuality(data.latitude, data.longitude, `${data.city} (IP Match)`);
                    document.getElementById('location-search').value = data.city;
                } else {
                    alert("Could not detect location natively or via IP.");
                }
            } catch(e) {
                 alert("Location access blocked and IP detection failed.");
            }
        };

        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(async (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                try {
                    const geoRes = await fetch(`https://api.openweathermap.org/geo/1.0/reverse?lat=${lat}&lon=${lon}&limit=1&appid=${API_KEY}`);
                    const geoData = await geoRes.json();
                    let name = "Current Location";
                    if(geoData && geoData.length > 0) name = geoData[0].name;
                    fetchAirQuality(lat, lon, name);
                    document.getElementById('location-search').value = name;
                } catch(e) {
                    fetchAirQuality(lat, lon, "Detected Location");
                }
            }, () => {
                // If denied or file:// context, use IP fallback
                fallbackIPLoc();
            });
        } else {
            fallbackIPLoc();
        }
    });

    // Default Load: New York
    window.searchCity("New York");

});
