#!/bin/sh
# Runs after 50-laravel-automations.sh. The add-on's container runs as root (see the
# Dockerfile), so `php artisan optimize` there writes Laravel's caches as root: the files
# in bootstrap/cache and storage/framework/views, and the folders view:cache creates,
# such as storage/framework/views/livewire and livewire/islands. PHP-FPM's workers run as
# www-data and compile Livewire components into those folders on first use, so each page
# behind the login failed with "tempnam(): file created in the system's temporary
# directory" (#206). Hand the caches back to www-data on every start.
set -e

APP_DIR="${APP_DIR:-/var/www/html}"

chown -R www-data:www-data "$APP_DIR/storage/framework" "$APP_DIR/storage/logs" "$APP_DIR/bootstrap/cache"
echo "[larapaper-ha] Laravel caches owned by www-data"
