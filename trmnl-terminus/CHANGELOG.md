# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
The version mirrors the [Terminus](https://github.com/usetrmnl/terminus) release
the add-on bundles, so add-on 0.66.0 ships Terminus 0.66.0. A wrapper-only fix
between upstream releases takes a `-1`, `-2` suffix.

## [0.91.0] - 2027-01-01

### Changed

- Updated Terminus to 0.91.0

## [0.90.0] - 2026-12-23

### Changed

- Updated Terminus to 0.90.0

## [0.89.0] - 2026-12-19

### Changed

- Updated Terminus to 0.89.0

## [0.88.1] - 2026-12-17

### Changed

- Updated Terminus to 0.88.1

## [0.87.0] - 2026-12-11

### Changed

- Updated Terminus to 0.87.0

## [0.86.0] - 2026-12-03

### Changed

- Updated Terminus to 0.86.0

## [0.85.0] - 2026-11-26

### Changed

- Updated Terminus to 0.85.0

## [0.84.0] - 2026-11-20

### Changed

- Updated Terminus to 0.84.0

## [0.83.0] - 2026-11-19

### Changed

- Updated Terminus to 0.83.0

## [0.82.0] - 2026-11-14

### Changed

- Updated Terminus to 0.82.0

## [0.81.0] - 2026-11-12

### Changed

- Updated Terminus to 0.81.0

## [0.80.0] - 2026-11-07

### Changed

- Updated Terminus to 0.80.0

### Fixed

- Terminus failing to start because Chromium could not write its profile
  under `/root`

## [0.79.0] - 2026-11-02

### Changed

- Updated Terminus to 0.79.0

## [0.78.0] - 2026-10-19

### Changed

- Updated Terminus to 0.78.0

## [0.77.0] - 2026-10-12

### Changed

- Updated Terminus to 0.77.0

## [0.76.0] - 2026-10-05

### Changed

- Updated Terminus to 0.76.0

## [0.75.0] - 2026-09-28

### Changed

- Updated Terminus to 0.75.0

## [0.74.0] - 2026-09-21

### Changed

- Updated Terminus to 0.74.0

## [0.73.0] - 2026-09-14

### Changed

- Updated Terminus to 0.73.0

## [0.72.0] - 2026-09-07

### Changed

- Updated Terminus to 0.72.0

## [0.71.0] - 2026-08-31

### Changed

- Updated Terminus to 0.71.0

## [0.70.0] - 2026-08-24

### Changed

- Updated Terminus to 0.70.0

## [0.69.0-1] - 2026-08-19

### Added

- Optional add-on options for Terminus settings such as
  `api_access_token_period`, the session and HTTP timeouts, the Puma thread
  and worker counts, the synchronizer toggles, and
  `rack_attack_allowed_subnets`. Each is exported as the matching environment
  variable only when set, so Terminus keeps its own defaults otherwise.

### Changed

- Sessions no longer expire by default. Terminus ends a session 24 hours after
  login however often its token is refreshed, which broke scheduled pushes
  overnight until someone signed in again

## [0.69.0] - 2026-08-17

### Changed

- Updated Terminus to 0.69.0

## [0.68.0] - 2026-08-10

### Changed

- Updated Terminus to 0.68.0

## [0.67.0] - 2026-08-02

### Changed

- Updated Terminus to 0.67.0

## [0.66.0] - 2026-08-02

### Added

- Initial public release of the Terminus Home Assistant Add-on
