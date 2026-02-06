.PHONY: help install dev dev-front dev-back build-prod start-prod stop-prod logs clean

# Affiche l'aide par défaut
help:
	@echo "Commandes disponibles :"
	@echo "  make install      : Installe les dépendances (npm install)"
	@echo "  make dev          : Lance le serveur de développement (local)"
	@echo "  make build-prod   : Construit l'image Docker de production"
	@echo "  make start-prod   : Lance le conteneur de production (détaché)"
	@echo "  make stop-prod    : Arrête le conteneur de production"
	@echo "  make logs         : Affiche les logs du conteneur"
	@echo "  make clean        : Supprime les conteneurs et images orphelines"

install:
	cd front && npm install

dev:
	$(MAKE) -s dev-back & \
	$(MAKE) -s dev-front & \
	wait
	
dev-front:
	cd front && npm run dev

dev-back:
	cd back && npm run start:dev

dev-db:
	docker-compose up solalim-db

build-prod:
	docker-compose build --no-cache

start-prod:
	docker-compose up -d

stop-prod:
	docker-compose down

logs:
	docker-compose logs -f

clean:
	docker-compose down --rmi all --volumes