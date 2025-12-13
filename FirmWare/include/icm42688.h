#pragma once

#include <Arduino.h>
#include <ICM42688.h>

// Initialize IMU sensor
void setupICM();

// Debug function
void print_Acc_XYZ();

// FreeRTOS task : read sensor and estimate angles
void sensorValues(void*);

// Calibration functions
void calibrateGyro();
void calibrateAcc();

struct SensorData {
  float ax, ay, az;
  float gyrox, gyroy, gyroz;
  float theta, thetaDot, thetaDotDot;
};
void getSensorData(SensorData* data);

