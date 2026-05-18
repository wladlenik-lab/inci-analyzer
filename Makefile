# =============================================================================
# INCI Analyzer — Makefile
# =============================================================================
#
# Использование:  make <команда>
# Пример:         make up
#                 make migrate
#                 make logs s=backend
#
# На Windows используй: nmake /f Makefile <команда>
# Или установи Make: https://gnuwin32.sourceforge.net/packages/make.htm
# =============================================================================

# Определяем compose-файл по умолчанию (dev)
COMPOSE         := docker compose
COMPOSE_PROD    := docker compose -f docker-compose.yml -f docker-compose.prod.yml
COMPOSE_FILE    := docker-compose.yml

# Сервис для логов по умолчанию (переопределяется: make logs s=nginx)
s ?= backend

# Домен для SSL (переопределяется: make ssl-init DOMAIN=example.com)
DOMAIN ?= yourdomain.com
EMAIL  ?= admin@yourdomain.com

.PHONY: help up up-local-llm down build restart restart-one logs logs-all ps shell-backend shell-db shell-redis shell-nginx \
        migrate migrate-down migrate-history migrate-new migrate-current \
        dump-db restore-db \
        admin-setup prometheus-auth inspect \
        ssl-init ssl-renew ssl-status ssl-enable \
        prod-up prod-down prod-build prod-logs prod-migrate \
        clean clean-all clean-images prune \
        health check \
        test test-unit test-integration test-e2e test-e2e-ui test-security test-performance test-resilience test-coverage \
        celery-status celery-ping celery-queues celery-purge celery-restart \
        chroma-reindex chroma-stats chroma-wipe \
        data-seed data-ingest-all data-ingest-cosing data-ingest-ewg data-ingest-obf data-download-sources data-enrich-llm data-generate-interactions seed-critical-interactions \
        backup-all backup-db restore-db-file \
        update-embeddings update-embeddings-multilingual \
        dev-frontend dev-admin dev-backend-local install-deps build-frontend build-admin \
        info version discovery-run discovery-update-index telegram-webhook telegram-webhook-info api-docs curl-health curl-ready


# ─────────────────────────────────────────────────────────────────────────────
# СПРАВКА
# ─────────────────────────────────────────────────────────────────────────────

help: ## Показать эту справку
	@echo ""
	@echo "  INCI Analyzer — команды управления Docker"
	@echo "  =========================================="
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}'
	@echo ""


# ─────────────────────────────────────────────────────────────────────────────
# ОСНОВНЫЕ КОМАНДЫ
# ─────────────────────────────────────────────────────────────────────────────

up: ## Запустить все сервисы в фоне
	$(COMPOSE) up -d
	@echo ""
	@echo "  ✅  Сервисы запущены:"
	@echo "  🌐  PWA:        http://localhost"
	@echo "  🔧  Admin:      http://localhost:5174  (только localhost)"
	@echo "  📊  Grafana:    http://localhost:3001   (только localhost)"
	@echo "  📈  Prometheus: http://localhost:9090   (только localhost)"
	@echo "  🐇  RabbitMQ:   http://localhost:15672  (только localhost)"
	@echo "  ℹ   Ollama:     не запущен (добавь: make up-local-llm)"
	@echo ""

up-local-llm: ## Запустить все сервисы + Ollama (локальная LLM, скачивает ~5GB)
	$(COMPOSE) --profile local-llm up -d
	@echo "✅  Сервисы запущены с Ollama (profile: local-llm)"

build: ## Пересобрать образы и запустить
	$(COMPOSE) up -d --build
	@echo "✅  Образы пересобраны и запущены"

down: ## Остановить все сервисы (данные сохраняются)
	$(COMPOSE) down
	@echo "✅  Сервисы остановлены"

restart: ## Перезапустить все сервисы
	$(COMPOSE) restart
	@echo "✅  Сервисы перезапущены"

restart-one: ## Перезапустить один сервис: make restart-one s=backend
	$(COMPOSE) restart $(s)
	@echo "✅  Сервис $(s) перезапущен"

ps: ## Статус всех контейнеров
	$(COMPOSE) ps

logs: ## Логи сервиса (по умолчанию backend): make logs s=nginx
	$(COMPOSE) logs -f --tail=100 $(s)

logs-all: ## Логи всех сервисов
	$(COMPOSE) logs -f --tail=50

health: ## Проверить состояние всех сервисов
	@echo "=== Healthchecks ==="
	@$(COMPOSE) ps --format "table {{.Name}}\t{{.Status}}\t{{.Health}}"
	@echo ""
	@echo "=== API Health ==="
	@curl -sf http://localhost/health && echo " ✅  API OK" || echo " ❌  API недоступен"
	@echo ""
	@echo "=== API Readiness ==="
	@curl -sf http://localhost/health/ready | python3 -m json.tool 2>/dev/null || echo "ℹ  Readiness check failed"

check: ## Проверить конфигурацию nginx
	$(COMPOSE) exec nginx nginx -t


# ─────────────────────────────────────────────────────────────────────────────
# БАЗЫ ДАННЫХ И МИГРАЦИИ
# ─────────────────────────────────────────────────────────────────────────────

migrate: ## Применить все миграции Alembic (upgrade head)
	$(COMPOSE) exec backend python -m alembic upgrade head
	@echo "✅  Миграции применены"

migrate-down: ## Откатить последнюю миграцию
	$(COMPOSE) exec backend python -m alembic downgrade -1
	@echo "✅  Последняя миграция откатана"

migrate-history: ## Показать историю миграций
	$(COMPOSE) exec backend python -m alembic history --verbose

migrate-current: ## Показать текущую версию схемы
	$(COMPOSE) exec backend python -m alembic current

migrate-new: ## Создать новую миграцию: make migrate-new name=add_something
	$(COMPOSE) exec backend python -m alembic revision --autogenerate -m "$(name)"
	@echo "✅  Новая миграция создана в backend/alembic/versions/"

shell-db: ## Открыть psql консоль PostgreSQL
	$(COMPOSE) exec postgres psql -U $${POSTGRES_USER:-postgres} -d $${POSTGRES_DB:-inci_db}

dump-db: ## Сделать дамп базы данных: make dump-db file=backup.sql
	$(COMPOSE) exec postgres pg_dump -U $${POSTGRES_USER:-postgres} $${POSTGRES_DB:-inci_db} > $(file)
	@echo "✅  Дамп сохранён в $(file)"

restore-db: ## Восстановить БД из дампа: make restore-db file=backup.sql
	$(COMPOSE) exec -T postgres psql -U $${POSTGRES_USER:-postgres} -d $${POSTGRES_DB:-inci_db} < $(file)
	@echo "✅  БД восстановлена из $(file)"


# ─────────────────────────────────────────────────────────────────────────────
# ОБОЛОЧКИ И ИНСПЕКЦИЯ
# ─────────────────────────────────────────────────────────────────────────────

shell-backend: ## Открыть bash в контейнере backend
	$(COMPOSE) exec backend bash

shell-redis: ## Открыть redis-cli
	$(COMPOSE) exec redis redis-cli --no-auth-warning -a "$${REDIS_PASSWORD}"

shell-nginx: ## Открыть sh в контейнере nginx
	$(COMPOSE) exec nginx sh

inspect: ## Проверить переменные окружения backend (секреты маскируются)
	@echo "=== Backend environment ==="
	$(COMPOSE) exec backend env | grep -v PASSWORD | grep -v SECRET | grep -v KEY | sort


# ─────────────────────────────────────────────────────────────────────────────
# ADMIN PANEL
# ─────────────────────────────────────────────────────────────────────────────

admin-setup: ## Сгенерировать пароль и TOTP-секрет для Admin Panel
	$(COMPOSE) exec backend python backend/scripts/generate_admin_totp.py
	@echo ""
	@echo "📋  Скопируй ADMIN_PANEL_PASSWORD_HASH и ADMIN_PANEL_TOTP_SECRET в .env"
	@echo "🔄  Затем: make build  (для пересборки)"


# ─────────────────────────────────────────────────────────────────────────────
# МОНИТОРИНГ (Prometheus basic auth)
# ─────────────────────────────────────────────────────────────────────────────

prometheus-auth: ## Создать файл basic_auth для Prometheus (читает из .env)
	@. ./.env && echo "$$PROMETHEUS_USERNAME:$$PROMETHEUS_PASSWORD" > docker/prometheus/basic_auth.txt
	@echo "✅  docker/prometheus/basic_auth.txt создан"
	@echo "ℹ   Перезапусти Prometheus: make restart-one s=prometheus"


# ─────────────────────────────────────────────────────────────────────────────
# SSL — Let's Encrypt (только для production с доменом)
# ─────────────────────────────────────────────────────────────────────────────

ssl-init: ## Получить SSL-сертификат: make ssl-init DOMAIN=example.com EMAIL=admin@example.com
	@echo "🔐  Получение SSL-сертификата для $(DOMAIN)..."
	@echo "⚠   Убедись, что nginx уже запущен (make up) и DNS $(DOMAIN) → этот сервер"
	$(COMPOSE) run --rm certbot certonly \
		--webroot \
		--webroot-path=/var/www/certbot \
		--email $(EMAIL) \
		--agree-tos \
		--no-eff-email \
		-d $(DOMAIN) \
		-d www.$(DOMAIN)
	@echo ""
	@echo "✅  Сертификат получен!"
	@echo "📝  Следующий шаг: раскомментируй HTTPS-блок в docker/nginx/conf.d/pwa.conf"
	@echo "    и замени yourdomain.com на $(DOMAIN)"
	@echo "    Затем: make build"

ssl-renew: ## Обновить SSL-сертификат вручную
	$(COMPOSE) run --rm certbot renew
	$(COMPOSE) exec nginx nginx -s reload
	@echo "✅  SSL-сертификат обновлён"

ssl-status: ## Проверить статус SSL-сертификатов
	$(COMPOSE) run --rm certbot certificates


# ─────────────────────────────────────────────────────────────────────────────
# PRODUCTION
# ─────────────────────────────────────────────────────────────────────────────

prod-up: ## Запустить в production режиме (HTTPS, Ollama, resource limits)
	$(COMPOSE_PROD) up -d
	@echo "✅  Production запущен"
	@echo "🌐  PWA:   https://$(DOMAIN)"
	@echo "🔧  Admin: http://localhost:5174"

prod-build: ## Пересобрать и запустить production
	$(COMPOSE_PROD) up -d --build

prod-down: ## Остановить production
	$(COMPOSE_PROD) down

prod-logs: ## Логи production: make prod-logs s=backend
	$(COMPOSE_PROD) logs -f --tail=100 $(s)

prod-migrate: ## Применить миграции в production
	$(COMPOSE_PROD) exec backend python -m alembic upgrade head


# ─────────────────────────────────────────────────────────────────────────────
# ОЧИСТКА
# ─────────────────────────────────────────────────────────────────────────────

clean: ## Остановить и удалить контейнеры (ДАННЫЕ СОХРАНЯЮТСЯ)
	$(COMPOSE) down --remove-orphans
	@echo "✅  Контейнеры удалены, volumes сохранены"

clean-all: ## ⚠ УДАЛИТЬ ВСЁ включая данные БД! (нужно подтверждение)
	@echo "⚠⚠⚠  ВНИМАНИЕ: будут удалены ВСЕ данные (БД, Redis, Chroma)!"
	@read -p "Введи 'yes' для подтверждения: " confirm && [ "$$confirm" = "yes" ] || exit 1
	$(COMPOSE) down -v --remove-orphans
	@echo "✅  Всё удалено"

clean-images: ## Удалить пересобранные Docker-образы проекта
	docker rmi $$(docker images | grep inci-analyzer | awk '{print $$3}') 2>/dev/null || true
	@echo "✅  Образы удалены"

prune: ## Очистить неиспользуемые Docker-ресурсы (не трогает данные проекта)
	docker system prune -f
	@echo "✅  Неиспользуемые ресурсы очищены"


# ─────────────────────────────────────────────────────────────────────────────
# ТЕСТИРОВАНИЕ
# ─────────────────────────────────────────────────────────────────────────────

test: ## Запустить все тесты backend (unit + integration)
	$(COMPOSE) exec backend python -m pytest backend/tests/ -v --tb=short

test-unit: ## Запустить только unit-тесты
	$(COMPOSE) exec backend python -m pytest backend/tests/unit/ -v

test-integration: ## Запустить только интеграционные тесты
	$(COMPOSE) exec backend python -m pytest backend/tests/integration/ -v

test-e2e: ## Запустить E2E тесты Playwright (локально, требуется установка)
	npm run test:e2e

test-e2e-ui: ## Запустить E2E тесты с UI
	npm run test:e2e:ui

test-security: ## Запустить security-тесты
	$(COMPOSE) exec backend python -m pytest backend/tests/security/ -v

test-performance: ## Запустить performance-тесты
	$(COMPOSE) exec backend python -m pytest backend/tests/performance/ -v

test-resilience: ## Запустить resilience-тесты
	$(COMPOSE) exec backend python -m pytest backend/tests/resilience/ -v

test-coverage: ## Запустить тесты с покрытием
	$(COMPOSE) exec backend python -m pytest backend/tests/ --cov=backend --cov-report=html --cov-report=term


# ─────────────────────────────────────────────────────────────────────────────
# CELERY — ФОНОВЫЕ ЗАДАЧИ
# ─────────────────────────────────────────────────────────────────────────────

celery-status: ## Проверить статус Celery worker
	$(COMPOSE) exec celery celery -A backend.tasks.notifications inspect stats

celery-ping: ## Проверить доступность Celery worker
	$(COMPOSE) exec celery celery -A backend.tasks.notifications inspect ping

celery-queues: ## Показать все очереди
	$(COMPOSE) exec celery celery -A backend.tasks.notifications inspect active_queues

celery-purge: ## Очистить все очереди Celery (осторожно!)
	@echo "⚠️  Это удалит все невыполненные задачи из очереди"
	@read -p "Введи 'yes' для подтверждения: " confirm && [ "$$confirm" = "yes" ] || exit 1
	$(COMPOSE) exec celery celery -A backend.tasks.notifications purge -f
	@echo "✅  Очереди очищены"

celery-restart: ## Перезапустить Celery worker
	$(COMPOSE) restart celery
	@echo "✅  Celery перезапущен"


# ─────────────────────────────────────────────────────────────────────────────
# CHROMA / ВЕКТОРНАЯ БАЗА ДАННЫХ
# ─────────────────────────────────────────────────────────────────────────────

chroma-reindex: ## Полная реиндексация ChromaDB (запустить вручную)
	$(COMPOSE) exec backend python backend/vector_db/index_ingredients.py
	@echo "✅  Реиндексация ChromaDB завершена"

chroma-stats: ## Показать статистику ChromaDB
	$(COMPOSE) exec backend python -c "
import asyncio
from backend.vector_db.chroma_client import get_chroma_client
async def stats():
    client = await get_chroma_client()
    count = await client.count()
    print(f'📊 Всего ингредиентов в Chroma: {count}')
asyncio.run(stats())
"

chroma-wipe: ## ⚠️ УДАЛИТЬ ВСЕ ДАННЫЕ ChromaDB (нужно подтверждение)
	@echo "⚠️⚠️⚠️  ВНИМАНИЕ: будут удалены ВСЕ векторные данные!"
	@read -p "Введи 'yes' для подтверждения: " confirm && [ "$$confirm" = "yes" ] || exit 1
	$(COMPOSE) exec backend rm -rf /app/chroma_db/*
	$(COMPOSE) restart backend
	@echo "✅  ChromaDB очищена, backend перезапущен"


# ─────────────────────────────────────────────────────────────────────────────
# ЗАГРУЗКА ДАННЫХ (Ингредиенты из внешних источников)
# ─────────────────────────────────────────────────────────────────────────────

data-seed: ## Засеять базу базовыми ингредиентами (для первого запуска)
	$(COMPOSE) exec backend python backend/scripts/seed_database.py
	@echo "✅  Базовые ингредиенты добавлены"

data-ingest-all: ## Загрузить данные из всех источников
	$(COMPOSE) exec backend python backend/scripts/run_ingestion.py
	@echo "✅  Загрузка из всех источников завершена"

data-ingest-cosing: ## Загрузить данные из COSING (ЕС база)
	$(COMPOSE) exec backend python backend/scripts/ingest_cosing.py
	@echo "✅  COSING данные загружены"

data-ingest-ewg: ## Загрузить данные из EWG (Environmental Working Group)
	$(COMPOSE) exec backend python backend/scripts/ingest_ewg.py
	@echo "✅  EWG данные загружены"

data-ingest-obf: ## Загрузить данные из OBF (Open Beauty Facts)
	$(COMPOSE) exec backend python backend/scripts/ingest_obf.py
	@echo "✅  OBF данные загружены"

data-download-sources: ## Скачать CSV-файлы из источников
	$(COMPOSE) exec backend python backend/scripts/download_data_sources.py
	@echo "✅  Файлы данных скачаны"

data-enrich-llm: ## Обогатить данные с помощью LLM
	$(COMPOSE) exec backend python backend/scripts/enrich_with_llm.py
	@echo "✅  Обогащение LLM завершено"

data-generate-interactions: ## Сгенерировать матрицу взаимодействий ингредиентов
	$(COMPOSE) exec backend python backend/scripts/generate_interactions.py
	@echo "✅  Матрица взаимодействий создана"

seed-critical-interactions: ## Засеять evidence-based критические взаимодействия (идемпотентно)
	$(COMPOSE) exec backend python -m backend.scripts.seed_critical_interactions
	@echo "✅  Критические взаимодействия добавлены (idempotent)"


# ─────────────────────────────────────────────────────────────────────────────
# BACKUP / ВОССТАНОВЛЕНИЕ VOLUMES
# ─────────────────────────────────────────────────────────────────────────────

backup-all: ## Создать полный бэкап всех volumes (требуется directory)
	@echo "📦 Создание бэкапа всех данных..."
	@mkdir -p backups/$(shell date +%Y%m%d_%H%M%S)
	docker run --rm -v inci-analyzer_postgres_data:/data -v $(PWD)/backups:/backup alpine tar czf /backup/postgres_$(shell date +%Y%m%d_%H%M%S).tar.gz -C /data .
	docker run --rm -v inci-analyzer_redis_data:/data -v $(PWD)/backups:/backup alpine tar czf /backup/redis_$(shell date +%Y%m%d_%H%M%S).tar.gz -C /data .
	docker run --rm -v inci-analyzer_chroma_data:/data -v $(PWD)/backups:/backup alpine tar czf /backup/chroma_$(shell date +%Y%m%d_%H%M%S).tar.gz -C /data .
	@echo "✅  Бэкап создан в backups/"

backup-db: ## Создать SQL дамп БД с меткой времени
	@mkdir -p backups
	$(COMPOSE) exec postgres pg_dump -U $${POSTGRES_USER:-postgres} $${POSTGRES_DB:-inci_db} > backups/backup_$(shell date +%Y%m%d_%H%M%S).sql
	@echo "✅  Дамп БД сохранён в backups/"

restore-db-file: ## Восстановить БД из файла: make restore-db-file file=backups/backup_20250101_120000.sql
	$(COMPOSE) exec -T postgres psql -U $${POSTGRES_USER:-postgres} -d $${POSTGRES_DB:-inci_db} < $(file)
	@echo "✅  БД восстановлена из $(file)"


# ─────────────────────────────────────────────────────────────────────────────
# ОБНОВЛЕНИЕ / MAINTENANCE
# ─────────────────────────────────────────────────────────────────────────────

update-embeddings: ## Обновить/скачать embedding модели (при смене модели в .env)
	$(COMPOSE) exec backend python -c "
from sentence_transformers import SentenceTransformer
import os
model = os.getenv('EMBEDDING_MODEL', 'all-MiniLM-L6-v2')
print(f'📥 Скачивание модели: {model}')
SentenceTransformer(model)
print('✅ Модель готова')
"
	$(COMPOSE) restart backend

update-embeddings-multilingual: ## Скачать мультиязычную embedding модель
	$(COMPOSE) exec backend python -c "
from sentence_transformers import SentenceTransformer
import os
model = os.getenv('EMBEDDING_MULTILINGUAL_MODEL', 'paraphrase-multilingual-MiniLM-L12-v2')
print(f'📥 Скачивание модели: {model}')
SentenceTransformer(model)
print('✅ Модель готова')
"


# ─────────────────────────────────────────────────────────────────────────────
# ЛОКАЛЬНАЯ РАЗРАБОТКА (без Docker)
# ─────────────────────────────────────────────────────────────────────────────

dev-frontend: ## Запустить frontend локально (npm run dev)
	npm run dev

dev-admin: ## Запустить admin panel локально
	cd admin-frontend && npm run dev

dev-backend-local: ## Запустить backend локально (требуется .env и запущенные сервисы)
	cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000

install-deps: ## Установить зависимости frontend и admin-frontend
	npm install
	cd admin-frontend && npm install

build-frontend: ## Собрать frontend для production
	npm run build

build-admin: ## Собрать admin panel для production
	cd admin-frontend && npm run build


# ─────────────────────────────────────────────────────────────────────────────
# ИНФОРМАЦИЯ О СИСТЕМЕ
# ─────────────────────────────────────────────────────────────────────────────

info: ## Показать информацию о проекте и ресурсах
	@echo "=========================================="
	@echo "  INCI Analyzer — System Info"
	@echo "=========================================="
	@echo ""
	@echo "📦 Docker Images:"
	@docker images | grep inci-analyzer || echo "   (нет образов проекта)"
	@echo ""
	@echo "💾 Volumes:"
	@docker volume ls | grep inci-analyzer || echo "   (нет volumes проекта)"
	@echo ""
	@echo "🌐 Сети:"
	@docker network ls | grep inci-analyzer || echo "   (сети не созданы)"
	@echo ""
	@echo "📊 Использование диска:"
	@docker system df

version: ## Показать версии компонентов
	@echo "=== Версии ==="
	$(COMPOSE) exec backend python --version
	$(COMPOSE) exec backend pip show fastapi | grep Version
	$(COMPOSE) exec postgres postgres --version
	$(COMPOSE) exec redis redis-server --version
	@echo "Node: $$(node --version)"
	@echo "NPM: $$(npm --version)"


# ─────────────────────────────────────────────────────────────────────────────
# АВТОДИСКАВЕРИНГ (Обновление данных ингредиентов)
# ─────────────────────────────────────────────────────────────────────────────

discovery-run: ## Запустить процесс автодискаверинга ингредиентов
	$(COMPOSE) exec backend python -m backend.autodiscovery.discovery_orchestrator
	@echo "✅  Автодискаверинг завершён"

discovery-update-index: ## Обновить векторный индекс после дискаверинга
	$(COMPOSE) exec backend python backend/autodiscovery/vector_index_updater.py
	@echo "✅  Векторный индекс обновлён"


# ─────────────────────────────────────────────────────────────────────────────
# TELEGRAM БОТ (если используется)
# ─────────────────────────────────────────────────────────────────────────────

telegram-webhook: ## Установить webhook для Telegram бота
	$(COMPOSE) exec backend python -c "
import asyncio
import os
from telegram import Bot
async def set_webhook():
    bot = Bot(token=os.getenv('TELEGRAM_BOT_TOKEN'))
    domain = os.getenv('DOMAIN', 'localhost')
    webhook_url = f'https://{domain}/api/v1/telegram/webhook'
    await bot.set_webhook(url=webhook_url)
    print(f'✅ Webhook установлен: {webhook_url}')
asyncio.run(set_webhook())
"

telegram-webhook-info: ## Показать информацию о webhook
	$(COMPOSE) exec backend python -c "
import asyncio
import os
from telegram import Bot
async def info():
    bot = Bot(token=os.getenv('TELEGRAM_BOT_TOKEN'))
    info = await bot.get_webhook_info()
    print(f'URL: {info.url}')
    print(f'Pending updates: {info.pending_update_count}')
asyncio.run(info())
"


# ─────────────────────────────────────────────────────────────────────────────
# ДОПОЛНИТЕЛЬНЫЕ КОМАНДЫ
# ─────────────────────────────────────────────────────────────────────────────

api-docs: ## Открыть Swagger UI документацию API
	@echo "🌐 Открываю http://localhost/docs"
	@python -c "import webbrowser; webbrowser.open('http://localhost/docs')" 2>/dev/null || echo "Открой вручную: http://localhost/docs"

curl-health: ## Проверить API через curl
	@curl -s http://localhost/health | python3 -m json.tool 2>/dev/null || curl -s http://localhost/health

curl-ready: ## Проверить readiness API
	@curl -s http://localhost/health/ready | python3 -m json.tool 2>/dev/null || curl -s http://localhost/health/ready


# =============================================================================
# Конец Makefile
# =============================================================================
