.PHONY: help setup test check test-frontend build-frontend check-pins

help: ## Show available targets
	@grep -E '^[a-zA-Z-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-16s %s\n", $$1, $$2}'

setup: ## Install Python dependencies (mirrors CI)
	uv sync --all-packages --extra dev
	uv pip install --python .venv/bin/python httpx

test: ## Run backend test suite
	.venv/bin/pytest -q

check: test ## CI-equivalent gate (no repo-root Python linter configured yet)

test-frontend: ## Install and test apps/agency-os (vitest)
	cd apps/agency-os && npm ci && npm run test

build-frontend: ## Typecheck and build apps/agency-os
	cd apps/agency-os && npm ci && npm run typecheck && npm run build

check-pins: ## Verify shared dependency pins agree across this repo
	python3 scripts/check_pins.py
