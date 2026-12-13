#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu 24.04 AWS Lightsail instance (run as the default
# `ubuntu` user):   curl -fsSL <raw url of this file> | bash      or   bash server-setup.sh
#
# Installs Docker, adds a 2 GB swap file (the 2 GB plan needs it during restarts),
# turns on automatic security updates, closes every inbound port except SSH, HTTP and
# HTTPS (Caddy serves the site), and prepares /opt/avoeline. Safe to run twice.
set -euo pipefail

echo "==> Updating packages"
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl ufw unattended-upgrades

echo "==> Automatic security updates"
sudo dpkg-reconfigure -f noninteractive unattended-upgrades

echo "==> Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
fi
sudo usermod -aG docker "$USER"
sudo systemctl enable --now docker

echo "==> 2 GB swap"
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> Firewall: SSH, HTTP, HTTPS (Caddy)"
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw --force enable

echo "==> /opt/avoeline"
sudo mkdir -p /opt/avoeline
sudo chown "$USER:$USER" /opt/avoeline
chmod 750 /opt/avoeline
# The deploy workflow pins the running image in .image; compose reads it with .env.
[ -f /opt/avoeline/.image ] || \
  echo "AVOELINE_IMAGE=ghcr.io/uili-grocery-huili-mocery/avoeline_website:latest" > /opt/avoeline/.image
grep -q COMPOSE_ENV_FILES ~/.bashrc || echo 'export COMPOSE_ENV_FILES=.env,.image' >> ~/.bashrc

echo
echo "Done. Log out and back in (docker group), then:"
echo "  1. put docker-compose.yml, Caddyfile and .env in /opt/avoeline (docs/deploy/aws-lightsail.md)"
echo "  2. chmod 600 /opt/avoeline/.env"
echo "  3. cd /opt/avoeline && docker compose pull && docker compose up -d   (reads .env and .image)"
