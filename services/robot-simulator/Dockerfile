FROM python:3.13-slim AS base
WORKDIR /app
ENV PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY simulator simulator

# docker build --target test; the schemas come in through a second build context.
FROM base AS test
COPY requirements-dev.txt .
RUN pip install --no-cache-dir -r requirements-dev.txt
COPY tests tests
COPY --from=contracts . /contracts
RUN python -m pytest -q

FROM base
USER nobody
CMD ["python", "-m", "simulator.main"]
