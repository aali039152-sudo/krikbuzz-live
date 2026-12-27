# Krikbuzz Live Architecture

## System Architecture

Browser
  |
  v
React + Vite Frontend
  |
  | HTTP REST API and Socket.IO
  v
Node.js + Express Backend
  |
  v
MongoDB Atlas

## Main Components

- Frontend: React and Vite
- Backend: Node.js and Express
- Real-time communication: Socket.IO
- Database: MongoDB Atlas with Mongoose
- Authentication: JWT and bcryptjs

## Data Models

- User: stores registered user and account information.
- Ball: stores match ball and score updates.
- Prediction: stores user match predictions.

## Design Decisions

- REST APIs handle normal client-server requests.
- Socket.IO supports real-time score and chat updates.
- MongoDB stores application data.
- JWT supports authenticated requests.
- Frontend and backend are deployed independently.

## Deployment

- Frontend: Render Static Site
- Backend: Render Web Service
- Database: MongoDB Atlas
