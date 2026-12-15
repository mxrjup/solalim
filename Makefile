.PHONY: help install claude-plugins graphify dev stop-dev dev-db build-prod build-prod-no-cache start-prod stop-prod logs clean

# Affiche l'aide par défaut
help:
	@echo "Commandes disponibles :"
	@echo "  make install      : Installe les dépendances locales (npm ci)"
	@echo "  make claude-plugins : Installe les plugins Claude Code du projet (ponytail, agent-skills)"
	@echo "  make graphify     : Installe graphify (graphe de code pour Claude Code, a besoin de uv)"
	@echo "  make dev          : Lance tout l'environnement de DEV avec Docker (Front, Back, DB, MinIO)"
	@echo "  make stop-dev     : Arrête l'environnement de DEV"
	@echo "  make dev-db       : Lance uniquement la DB et MinIO (pour lancer le back en local)"
	@echo "  make build-prod   : Construit l'image Docker de production"
	@echo "  make start-prod   : Lance le conteneur de production (détaché)"
	@echo "  make stop-prod    : Arrête la production (garde les données)"
	@echo "  make logs         : Affiche les logs de la production"
	@echo "  make clean        : Supprime les conteneurs et les images locales (garde les volumes et l'image MinIO)"

install:
	cd front && npm ci && cd ../back && npm ci
	
claude-plugins:
	claude plugin install ponytail --marketplace DietrichGebert/ponytail --scope project
	claude plugin install agent-skills --marketplace addyosmani/agent-skills --scope project

graphify:
	@command -v uv >/dev/null || { echo "uv est requis : https://docs.astral.sh/uv/getting-started/installation/"; exit 1; }
	uv tool install graphifyy
	graphify install --platform claude

dev:
	docker compose -f docker-compose.dev.yml up --build
	
stop-dev:
	docker compose -f docker-compose.dev.yml down

dev-db:
	docker compose -f docker-compose.dev.yml up solalim-db minIO

build-prod-no-cache:
	docker compose build --no-cache

build-prod:
	docker compose build

start-prod:
	docker compose up -d

stop-prod:
	docker compose down

logs:
	docker compose logs -f

clean:
	docker compose down --rmi local