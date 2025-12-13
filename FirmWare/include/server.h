#pragma once

#include <WebServer.h>
#include <WebSocketsServer.h>

// Initialize server + SPIFFS
void setupServer();

// FreeRTOS task : client connection management
void handleRoot(void*);

// FreeRTOS task : real-time data streaming
void broadcastSensorData(void*);
