#include "server.h"
#include <SPIFFS.h>
#include <WebServer.h>
#include <WebSocketsServer.h>
#include <ArduinoJson.h>
#include "icm42688.h"

WebServer server(80);
WebSocketsServer webSocket(81);

static volatile bool acquisitionActive = false;

// --- Available SPIFFS files (debug) ---
void listSPIFFSFiles() {
  File root = SPIFFS.open("/");
  if (!root) {
    Serial.println("Error reading directory");
    return;
  }
  root.rewindDirectory();
  while (true) {
    File entry = root.openNextFile();
    if (!entry) break;
    Serial.println(entry.name());
    entry.close();
  }
}

// --- Static files (HTML, CSS, JS) ---
void setupStaticRoutes() {
  server.on("/", HTTP_GET, []() {
    File file = SPIFFS.open("/index.html", "r");
    if (!file) return server.send(404, "text/plain", "File not found");
    server.send(200, "text/html", file.readString());
    file.close();
  });

  server.on("/style.css", HTTP_GET, []() {
    File file = SPIFFS.open("/style.css", "r");
    if (!file) return server.send(404, "text/plain", "CSS file not found");
    server.streamFile(file, "text/css");
    file.close();
  });

  server.on("/script.js", HTTP_GET, []() {
    File file = SPIFFS.open("/script.js", "r");
    if (!file) return server.send(404, "text/plain", "JS file not found");
    server.streamFile(file, "application/javascript");
    file.close();
  });
}

// --- Commands (start/stop/calibrations) ---
void setupCommandRoutes() {
  server.on("/start", HTTP_GET, []() {
    acquisitionActive = true;
    server.send(200, "text/plain", "Acquisition started!");
  });

  server.on("/stop", HTTP_GET, []() {
    acquisitionActive = false;
    server.send(200, "text/plain", "Acquisition stoped!");
  });

  server.on("/calibrate_accel", HTTP_GET, []() {
    if (!acquisitionActive) {
      calibrateAcc();
      server.send(200, "text/plain", "Accelerometer calibrated!");
    } else {
      server.send(400, "text/plain", "Stoping acc acquisition before calibration.");
    }
  });

  server.on("/calibrate_gyro", HTTP_GET, []() {
    if (!acquisitionActive) {
      calibrateGyro();
      server.send(200, "text/plain", "Gyrometer calibrated!");
    } else {
      server.send(400, "text/plain", "Stoping gyro acquisition before calibration.");
    }
  });
}

// --- WebSockets ---
void setupWebSocketEvents() {
  webSocket.onEvent([](uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
    String message = String((char*)payload);

    switch (type) {
      case WStype_CONNECTED:
        Serial.printf("[WebSocket] Client %u connected\n", num);
        webSocket.sendTXT(num, "Welcome on WebSocket server!");
        break;

      case WStype_DISCONNECTED:
        Serial.printf("[WebSocket] Client %u disconnected\n", num);
        break;

      case WStype_TEXT:
        Serial.printf("[WebSocket] Message received from %u: %s\n", num, payload);
        if (message == "start") {
          acquisitionActive = true;
          webSocket.sendTXT(num, "Acquisition started!");
        } else if (message == "stop") {
          acquisitionActive = false;
          webSocket.sendTXT(num, "Acquisition stoped!");
        } else {
          webSocket.sendTXT(num, "Unknown command!");
        }
        break;

      default:
        break;
    }
  });
}

// --- Setup SPIFFS + WebSocket servers ---
void setupServer() {
  if (!SPIFFS.begin(true)) {
    Serial.println("Error while mounting SPIFFS");
    return;
  }
  server.begin();
  listSPIFFSFiles();
  setupStaticRoutes();
  setupCommandRoutes();
  setupWebSocketEvents();
  webSocket.begin();
}

// --- Task managing web clients ---
void handleRoot(void*) {
  while (true) {
    server.handleClient();
    webSocket.loop();
    vTaskDelay(pdMS_TO_TICKS(50));
  }
}

// --- Task broadcasting sensor data ---
void broadcastSensorData(void*) {
  int messageCount = 0;
  unsigned long acquisitionStartTime = 0;
  bool wasActive = false;

  const TickType_t period = pdMS_TO_TICKS(25);  // 40 Hz
  TickType_t lastWakeTime;

  while (true) {
    if (acquisitionActive) {
      if (!wasActive) {
        // Start new session
        acquisitionStartTime = millis();
        messageCount = 0;
        lastWakeTime = xTaskGetTickCount();  // initialized at the start of acquisition
        wasActive = true;
      }

      struct SensorData data;
      getSensorData(&data);

      StaticJsonDocument<256> jsonDoc;
      jsonDoc["count"] = messageCount;
      jsonDoc["ax"] = data.ax;
      jsonDoc["az"] = data.az;
      jsonDoc["ay"] = data.ay;
      jsonDoc["gyrox"] = data.gyrox ;
      jsonDoc["gyroy"] = data.gyroy ;
      jsonDoc["gyroz"] = data.gyroz ;
      jsonDoc["theta"] = data.theta;
      jsonDoc["thetaDot"] = data.thetaDot;
      jsonDoc["thetaDotDot"] = data.thetaDotDot;

      String jsonString;
      serializeJson(jsonDoc, jsonString);

      if (jsonString.indexOf("theta") < 0 || jsonString.indexOf("ax") < 0) {
        Serial.println("WebSocket serialization error!");
      } else {
        webSocket.broadcastTXT(jsonString);
        messageCount++;

        if (messageCount % 100 == 0) {
          Serial.printf("%d messages sent\n", messageCount);
        }
      }

      vTaskDelayUntil(&lastWakeTime, period);  // synchronize at 40 Hz

    } else {
      if (wasActive) {
        unsigned long duration = millis() - acquisitionStartTime;
        float seconds = duration / 1000.0;
        Serial.printf("Acquisition stoped. Duration : %.2f s — Total sent : %d messages\n",
                      seconds, messageCount);
        wasActive = false;
      }

      vTaskDelay(pdMS_TO_TICKS(200));  // wait if not active
    }
  }
}

