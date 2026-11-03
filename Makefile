# Calidad del frontend en local. Lo mismo corre en GitHub Actions en los PR hacia
# main (.github/workflows/calidad.yml). Angular CLI 22 pide Node >= 22.22.3 o >= 24.15;
# con un Node más viejo: `make calidad DOCKER=1` (corre todo en node:24-slim).
#   make calidad   tipos (tsc) + ESLint (angular-eslint) + Prettier + pruebas con cobertura >= 80 % + build

ifdef DOCKER
EJECUTAR = docker run --rm --network host -u $$(id -u):$$(id -g) -v "$(CURDIR):/app:z" -w /app \
	-e HOME=/tmp -e NG_CLI_ANALYTICS=false node:24-slim
else
EJECUTAR =
endif

.PHONY: dependencias calidad typecheck lint pruebas build

dependencias:
	$(EJECUTAR) npm ci --no-audit --no-fund

calidad: typecheck lint pruebas build

typecheck:
	$(EJECUTAR) npm run typecheck

lint:
	$(EJECUTAR) npm run lint

pruebas:
	$(EJECUTAR) npm run test:cov

build:
	$(EJECUTAR) npx ng build

# Prueba de navegador de punta a punta (Playwright en Docker). Capturas en e2e/capturas/.
# Necesita inf01 (BASE_URL), ms01 con MS01_ADMIN_INICIAL_CORREO=admin@ejemplo.com y ms08
# simulado (MS08_URL); el administrador inicial debe estar sin contraseña (base nueva).
BASE_URL ?= http://localhost:8099
MS08_URL ?= http://localhost:8108
PLAYWRIGHT ?= mcr.microsoft.com/playwright:v1.55.0-noble

.PHONY: e2e
e2e:
	mkdir -p e2e/capturas
	docker run --rm --network host -v "$(CURDIR)/e2e:/e2e:z" -w /tmp -e HOME=/tmp \
		-e BASE_URL=$(BASE_URL) -e MS08_URL=$(MS08_URL) -e SALIDA=/e2e/capturas $(PLAYWRIGHT) \
		sh -c "npm i -s playwright@1.55.0 > /dev/null 2>&1 && cp /e2e/*.mjs . && node flujo-autenticacion.mjs && node flujo-identidad.mjs"
