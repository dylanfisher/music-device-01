#!/bin/bash
# Run once on the Raspberry Pi:  bash install_tools.sh
set -e
sudo raspi-config nonint do_i2c 0
sudo apt update && sudo apt install -y git i2c-tools python3-lgpio
python3 -m venv --system-site-packages ~/visor
source ~/visor/bin/activate
pip install adafruit-circuitpython-neotrellis adafruit-circuitpython-seesaw \
  adafruit-circuitpython-ssd1306 adafruit-circuitpython-tca9548a \
  adafruit-extended-bus gpiozero pillow
ls /dev/i2c-* || echo "No i2c devices yet: add the config lines and restart first."
git clone https://github.com/raspberrypi/Pi-Codec.git ~/Pi-Codec || true
echo "Done. Before each test run: source ~/visor/bin/activate"
