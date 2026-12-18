.PHONY: help install claude-plugins graphify dev stop-dev dev-db build-prod build-prod-no-cache start-prod stop-prod logs clean backup restore

# Sauvegarde : prod par défaut ; en dev, COMPOSE="docker compose -f docker-compose.dev.yml"
COMPOSE ?= docker compose
BACKUP_DIR ?= backups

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
	@echo "  make backup       : Sauvegarde la base et les images MinIO dans backups/"
	@echo "  make restore DB=backups/db-….dump MINIO=backups/minio-….tar : Remet une sauvegarde"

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

# shortcut: archive de /data pendant que MinIO tourne ; une image envoyée pendant la sauvegarde peut manquer. Passer à `mc mirror` si le trafic grandit.
backup:
	@umask 077 && mkdir -p $(BACKUP_DIR) && chmod 700 $(BACKUP_DIR) && \
	s=$$(date +%Y%m%d-%H%M%S) && d=$(BACKUP_DIR) && \
	$(COMPOSE) exec -T solalim-db sh -c 'pg_dump -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" -Fc' > $$d/db-$$s.dump.tmp && \
	$(COMPOSE) exec -T minIO tar -C /data -cf - . > $$d/minio-$$s.tar.tmp && \
	mv $$d/db-$$s.dump.tmp $$d/db-$$s.dump && mv $$d/minio-$$s.tar.tmp $$d/minio-$$s.tar && \
	echo "Sauvegarde : $$d/db-$$s.dump et $$d/minio-$$s.tar"

# Remplace la base par la sauvegarde (une transaction : rien ne change en cas d'erreur). MinIO : les images de la sauvegarde sont réécrites ; une image plus récente reste, sans réseau qui la cite.
# shortcut: --clean ne retire pas une table créée après la sauvegarde (migration plus récente) ; dans ce cas, repartir d'un volume de base vide avant de restaurer.
restore:
	@test -f "$(DB)" && test -f "$(MINIO)" || { echo "Usage : make restore DB=backups/db-….dump MINIO=backups/minio-….tar"; exit 1; }
	$(COMPOSE) stop solalim-back
	$(COMPOSE) exec -T solalim-db sh -c 'pg_restore -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction' < "$(DB)" || { echo "Échec : base inchangée, back arrêté."; exit 1; }
	$(COMPOSE) stop minIO
	$(COMPOSE) run --rm -T --no-deps --entrypoint tar minIO -C /data -xf - < "$(MINIO)"
	$(COMPOSE) start minIO solalim-back
	@echo "Restauration finie."
