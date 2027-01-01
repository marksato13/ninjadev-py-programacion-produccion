FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY alembic.ini .
COPY alembic alembic
COPY app app
# Donde `app.permisos` deja la dirección de la base para la API. El volumen nuevo hereda este dueño.
RUN install -d -o nobody -m 700 /claves
USER nobody
# Con DATABASE_URL, primero pone la base al día; si la migración falla, no arranca. En el servidor lo hace `migrar`.
CMD ["sh", "-c", "if [ -n \"$DATABASE_URL\" ]; then alembic upgrade head || exit 1; fi; exec uvicorn app.main:app --host 0.0.0.0 --port 8030"]
