.PHONY: help install claude-plugins graphify dev stop-dev dev-db build-prod build-prod-no-cache start-prod stop-prod logs clean backup restore deploy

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
	@echo "  make deploy REF=v1.0.0 : Sauvegarde, passe à la version REF, reconstruit, relance, vérifie /api/health"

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

# Déploie une version (docs/recette.md). Sauvegarde d'abord si la pile tourne ; en cas d'échec, affiche le retour arrière.
deploy:
	@test -n "$(REF)" || { echo "Usage : make deploy REF=v1.0.0"; exit 1; }
	@test -f .env || { echo "Fichier .env absent (modèle : .env.example)."; exit 1; }
	@test -z "$$(git status --porcelain --untracked-files=no)" || { echo "Des fichiers suivis sont modifiés : déploiement refusé."; exit 1; }
	@if [ -n "$$($(COMPOSE) ps -q --status running solalim-db)" ]; then $(MAKE) --no-print-directory backup; else echo "Pile arrêtée : pas de sauvegarde (premier déploiement)."; fi
	@git fetch --tags origin
	@git rev-parse -q --verify "$(REF)^{commit}" >/dev/null || { echo "Version inconnue : $(REF). Rien n'a changé."; exit 1; }
	@prev=$$(git rev-parse HEAD) && git checkout -q --detach "$(REF)" && echo "Version : $(REF) (avant : $$prev)" && \
	port=$$(sed -n 's/^HTTP_PORT=//p' .env | tr -d '"\r') && \
	{ $(COMPOSE) build && $(COMPOSE) up -d --wait && curl -fsS --retry 5 --retry-delay 2 --retry-all-errors "http://localhost:$$port/api/health" >/dev/null; } || \
	{ echo "Échec du déploiement. Retour arrière : git checkout $$prev, puis make build-prod start-prod. Si une migration a tourné, restaurer la dernière sauvegarde (make restore)."; exit 1; }
	@echo "Déploiement fini : /api/health répond."
