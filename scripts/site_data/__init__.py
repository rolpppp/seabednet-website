"""Builds data/site_data.json from the thesis results (feature 002). See specs/002-site-data/plan.md."""

# Bumped when the exporter's output changes for the same inputs. Never starts with "FIXTURE": the frontend refuses
# data whose generator_version does (frontend/lib/site-data/validate.ts).
GENERATOR_VERSION = "002-1.0.0"

SCHEMA_VERSION = "1.1.0"
