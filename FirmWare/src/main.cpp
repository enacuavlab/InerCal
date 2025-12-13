#include <WiFi.h>
#include <Arduino.h>
#include <SPI.h>
#include "wifi_config.h"
#include "icm42688.h"
#include "server.h"
#include "freertos/FreeRTOS.h"

#define LED 2  // Status LED

float previousAcc = 0;
float currentAcc = 0;

// Blinking task for system monitoring
void blinker(void*) {
  pinMode(LED, OUTPUT);
  while (true) {
    digitalWrite(LED, HIGH);
    vTaskDelay(pdMS_TO_TICKS(500));
    digitalWrite(LED, LOW);
    vTaskDelay(pdMS_TO_TICKS(500));
  }
}

void blinker_fast(void*) {
  pinMode(LED, OUTPUT);
  while (true) {
    digitalWrite(LED, HIGH);
    vTaskDelay(pdMS_TO_TICKS(100));
    digitalWrite(LED, LOW);
    vTaskDelay(pdMS_TO_TICKS(100));
  }
}

// Init ESP
void setup() {
  // Fast blinking during startup
  TaskHandle_t fastBlinkHandle = NULL;
  xTaskCreate(blinker_fast, "BlinkerStartup", 1024, NULL, 1, fastBlinkHandle);

  Serial.begin(115200);
  delay(5000);  // Give time to open serial port

  Serial.println("Boot ESP32...");

  // Create access point
  WiFi.softAP(ssid, password);
  Serial.println("Access point created!");
  Serial.println("IP adress: " + WiFi.softAPIP().toString());

  // Initialize sensor ICM42688 via SPI
  Serial.println("Initialize ICM...");
  setupICM();
  Serial.println("IMU OK");

  // Initialize server SPIFFS and WebSocket
  Serial.println("Setup Server...");
  setupServer();
  Serial.println("Server OK");

  // FreeRTOS tasks: capteur, communication, Web
  xTaskCreatePinnedToCore(sensorValues, "SensorValues", 4096, NULL, 1, NULL, 1);
  xTaskCreatePinnedToCore(broadcastSensorData, "BroadcastData", 8192, NULL, 1, NULL, 0);
  xTaskCreatePinnedToCore(handleRoot, "HandleRoot", 4096, NULL, 1, NULL, 0);

  Serial.println("Setup done!");

  // Task normal blink
  vTaskSuspend(fastBlinkHandle);
  xTaskCreate(blinker, "Blinker", 1024, NULL, 1, NULL);
  Serial.println("Task Blinker OK");

}

void loop() {
  vTaskDelay(pdMS_TO_TICKS(100));  // Let the system run
}

