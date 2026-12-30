FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-gdal python3-numpy ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY imagery.py /app/imagery.py
COPY imagery_test.py /app/imagery_test.py
ENV PROJ_NETWORK=OFF GDAL_DISABLE_READDIR_ON_OPEN=EMPTY_DIR TILE_DIR=/data/satelite
EXPOSE 8093
ENTRYPOINT ["/usr/bin/python3", "/app/imagery.py"]
