.PHONY: help setup test check test-frontend build-frontend check-pins lint

help: ## Show available targets
	@grep -E '^[a-zA-Z-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-16s %s\n", $$1, $$2}'

setup: ## Install Python dependencies (mirrors CI)
	uv sync --all-packages --extra dev
	uv pip install --python .venv/bin/python httpx

test: ## Run backend test suite
	.venv/bin/pytest -q

lint: ## Run Ruff (config: ruff.toml)
	uv run --extra dev ruff check .

check: lint test ## CI-equivalent Python gate (lint + tests; frontend: build-frontend)

test-frontend: ## Install and test apps/agency-os (vitest)
	cd apps/agency-os && npm ci && npm run test

build-frontend: ## Typecheck and build apps/agency-os
	cd apps/agency-os && npm ci && npm run typecheck && npm run build

check-pins: ## Verify shared dependency pins agree across this repo
	python3 scripts/check_pins.py
