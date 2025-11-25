import numpy as np
import json
import scipy.signal as signal
import scipy.optimize as optimize
import matplotlib.pyplot as plt
import argparse

parser = argparse.ArgumentParser()

parser.add_argument("-p", "--plot", action="store_true", help="plot results")
parser.add_argument("-o", "--offset", help="offset value", type=float, default=0.)
parser.add_argument("file", help="log file name", default="file")
args = parser.parse_args()

with open(args.file) as f:
    obj = json.load(f)

# === Extraire les paramètres
params = obj["parametres"]
m = float(params["m"])
g = float(params["g"])
D = float(params["D"])
h = float(params["h"])
fs = int(params["fs"])

print(f"Parameters : m={m} kg, g={g} m/s², D={D} m, h={h} m, fs={fs} Hz")

# === Extraire les données
data = obj["donnees"]
if not data:
    raise ValueError("No data available")

thetaDot_deg = np.array([d['thetaDot'] for d in data])
theta_deg    = np.array([d['theta'] for d in data])
time         = np.arange(len(theta_deg)) / fs

if len(theta_deg) < 200:
    raise ValueError(f"Not enough points ({len(theta_deg)})")

# === Nettoyage initial
# TODO use args
nb_trim_start = 0 #int(15 * fs)
nb_trim_end = 1 #int(2 * fs)

#thetaDot_deg = thetaDot_deg[nb_trim_start:-nb_trim_end]
#theta_deg    = theta_deg[nb_trim_start:-nb_trim_end]
#time         = time[nb_trim_start:-nb_trim_end]

# === Conversion en radians
thetaDot = np.deg2rad(thetaDot_deg)
theta    = np.deg2rad(theta_deg)
mean_theta = np.mean(theta)
theta = theta - mean_theta

# === Filtrage et dérivée
thetaDot_filtered = signal.savgol_filter(thetaDot, window_length=11, polyorder=2)
thetaDotDot = np.gradient(thetaDot_filtered, time)

thetaDotDot = thetaDotDot[nb_trim_start:-nb_trim_end]
thetaDot_filtered = thetaDot_filtered[nb_trim_start:-nb_trim_end]
thetaDot = thetaDot[nb_trim_start:-nb_trim_end]
theta    = theta[nb_trim_start:-nb_trim_end]
time     = time[nb_trim_start:-nb_trim_end]

# === Modèle physique
def model(p, _th, _th_dot):
    I, C, K_D = p
    denom = np.sqrt(1. - 0.5 * (D/h)**2 * (1. - np.cos(_th)))
    restoring =  (m * g * D**2) / (4. * h) * np.sin(_th) / denom
    _th_dot_dot = - ((K_D * np.fabs(_th_dot) + C) * _th_dot + restoring) / I
    return _th_dot_dot

def err(p, _th, _th_dot, _th_dot_dot):
    return _th_dot_dot - model(p, _th, _th_dot)

p0 = [0.01, 0.001, 0.001]
bounds = [(1e-7, 0, 0), (np.inf, np.inf, np.inf)]
result = optimize.least_squares(err, p0, args=(theta, thetaDot_filtered, thetaDotDot), bounds=bounds)

if not result.success:
    print("Optimization failed :", result.message)

I_opt, C_opt, K_D_opt = result.x
I_offset = args.offset

print("\n=== Results ===")
print(f"Inertia I             : {I_opt-I_offset:.6f} kg·m²")
print(f"Viscous Damping C     : {C_opt:.6f} kg·m²/s")
print(f"Aerodynamic Drag K_D  : {K_D_opt:.6f} kg·m²/rad²")

# === Plot
if (args.plot):
    thetaDotDot_model = model((I_opt, C_opt, K_D_opt), theta, thetaDot)

    plt.figure(figsize=(12, 15))

    plt.subplot(311)
    plt.plot(time, np.rad2deg(theta), label="Theta")
    plt.xlabel("Time (s)")
    plt.ylabel("Angle (deg)")
    plt.legend()
    plt.grid(True)

    plt.subplot(312)
    plt.plot(time, np.rad2deg(thetaDot), label="ThetaDot")
    plt.plot(time, np.rad2deg(thetaDot_filtered), label="ThetaDot filtered")
    plt.xlabel("Time (s)")
    plt.ylabel("Angular speed (deg/s)")
    plt.legend()
    plt.grid(True)
    
    plt.subplot(313)
    plt.plot(time, np.rad2deg(thetaDotDot), label="ThetaDotDot measured", color="orange")
    plt.plot(time, np.rad2deg(thetaDotDot_model), label="ThetaDotDot model", linestyle="--")
    plt.xlabel("Time (s)")
    plt.ylabel("Angular acceleration (deg/s²)")
    plt.legend()
    plt.grid(True)
    
    plt.show()

