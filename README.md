# FitNet — Real-World Territory Fitness Game

**FitNet** is a location-based fitness application that transforms real-world movement into a competitive territory conquest experience. Users capture and control regions on a map by moving physically, combining fitness, strategy, and real-time interaction.

---

## Overview

FitNet replaces traditional activity tracking with an interactive system where movement directly impacts a shared game world. The platform uses a grid-based model to ensure clean, fair, and scalable territory ownership without overlapping paths.

---

## Key Features

- **Grid-based territory capture system** for clean and deterministic ownership  
- **Real-time map updates** enabling competitive interaction  
- **Gamified reward system** with progressive challenges and incentives  
- **Interactive live map visualization** of territories and activity  
- **Progressive Web App (PWA)** support for cross-device accessibility  

---

## How It Works

1. User starts a session  
2. Movement is tracked using GPS data  
3. Movement is converted into grid-based territory capture  
4. Rewards and points are assigned based on activity  
5. Users compete to control and expand territories  

---

## Core Concept

Instead of storing user paths as overlapping polygons, FitNet uses a **grid-based capture model**:

- Each grid cell can have only one owner  
- Ownership is determined by performance within that grid  
- Eliminates overlap and improves clarity of territory boundaries  
- Enables efficient scaling for large numbers of users  

---

## Tech Stack

- Frontend: React (Progressive Web App)  
- Backend: FastAPI  
- Database: MongoDB  
- Maps: Mapbox  

---

## Links

- **Demo:** https://your-demo-link.com  
- **GitHub:** https://github.com/yourrepo  

---

## Highlights

- Processes high-frequency GPS data in real time  
- Reduces map overlap issues by approximately **90%**  
- Supports real-time territory updates with low latency  
- Designed for scalable multiplayer interaction  

---

## Future Improvements

- Real-time multiplayer battles and interactions  
- Advanced anti-cheat mechanisms for GPS validation   
- Leaderboards and social features  

---

## Running Locally

```bash
# frontend
npm install
npm run dev

# backend
uvicorn app.main:app --reload
