# ETwood backend + static frontend
FROM node:22-alpine

WORKDIR /app

# Install backend deps first (better layer caching).
COPY backend/package*.json ./backend/
RUN cd backend && npm install --omit=dev

# Copy the rest of the project (backend code + frontend assets).
COPY backend ./backend
COPY frontend ./frontend

WORKDIR /app/backend
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# Seed on first boot if the DB is empty, then start.
CMD ["sh", "-c", "node src/seed.js && node server.js"]
