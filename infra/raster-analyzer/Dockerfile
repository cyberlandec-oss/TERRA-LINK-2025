FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-gdal python3-numpy ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY analyzer.py /app/analyzer.py
COPY analyzer_test.py /app/analyzer_test.py
USER 65534:65534
# Sin red (la red del servicio es interna), sin PROJ remoto y sin lecturas de directorio: solo lee rásteres bajo RASTER_ROOT (volumen de solo lectura).
ENV PROJ_NETWORK=OFF GDAL_DISABLE_READDIR_ON_OPEN=EMPTY_DIR RASTER_ROOT=/data/rasters
EXPOSE 8092
CMD ["/usr/bin/python3", "/app/analyzer.py"]
