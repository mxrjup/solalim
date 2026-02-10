.PHONY: help install dev dev-front dev-back build-prod start-prod stop-prod logs clean

# Affiche l'aide par défaut
help:
	@echo "Commandes disponibles :"
	@echo "  make install      : Installe les dépendances (npm install)"
	@echo "  make dev          : Lance le serveur de développement (local)"
	@echo "  make dev-front    : Lance le serveur de développement pour le front-end"
	@echo "  make dev-back     : Lance le serveur de développement pour le back-end"
	@echo "  make dev-db       : Lance le conteneur de la base de données en développement"
	@echo "  make dev-minio    : Lance le conteneur MinIO en développement"
	@echo "  make build-prod   : Construit l'image Docker de production"
	@echo "  make start-prod   : Lance le conteneur de production (détaché)"
	@echo "  make stop-prod    : Arrête le conteneur de production"
	@echo "  make logs         : Affiche les logs du conteneur"
	@echo "  make clean        : Supprime les conteneurs et images orphelines"

install:
	cd front && npm install \
	&& cd ../back && npm install

dev:
	$(MAKE) -s dev-db & \
	$(MAKE) -s dev-minio & \
	$(MAKE) -s dev-front & \
	$(MAKE) -s dev-back & \
	wait
	
dev-front:
	cd front && npm run dev

dev-back:
	cd back && npm run start:dev

dev-db:
	docker-compose up solalim-db

dev-minio:
	docker-compose up minIO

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