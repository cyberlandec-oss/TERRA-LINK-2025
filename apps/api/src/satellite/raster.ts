import { Body, Controller, Get, Inject, Injectable, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsISO8601, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Min } from 'class-validator';
import { randomUUID } from 'crypto';
import { sql, type Kysely } from 'kysely';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { AppError, conflict } from '../common/errors';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authz/authorization.service';
import { CurrentUser, type AuthUser, type AuthedRequest } from '../auth/auth';
import { SATELLITE_COVERAGE_MANAGE } from './coverage';

// SAT-08 F1 · registro de PRODUCTOS y TESELAS de ráster abierto para el análisis propio de Terra Link (proveedor TL_RASTER, kind LOCAL_RASTER).
// Contrato: docs/decisiones/SAT-08-ANALISIS-RASTER-ABIERTO-LATAM-2026-12-18.md. Solo la plataforma registra (mismo permiso que las extensiones). Todo es append-only: corregir = registro nuevo
// que sustituye al anterior. Registrar una tesela NO la descarga ni analiza nada (F2–F4); deja constancia de qué archivo exacto (SHA-256) respalda cada resultado futuro.
export const RASTER_PROVIDER_CODE = 'TL_RASTER';

export class RegisterRasterProductDto {
  @ApiProperty() @IsUUID() operation_id!: string;
  @ApiProperty({ description: 'Prefijo estable del dataset (p. ej. HANSEN_GFC, JRC_GFC2020, JRC_TMF).' }) @IsString() @Matches(/^[A-Za-z0-9_.-]{2,60}$/) dataset_key!: string;
  @ApiProperty() @IsString() @Length(2, 200) dataset_name!: string;
  @ApiProperty({ description: 'Versión del producto tal como la publica la fuente (p. ej. GFC-2024-v1.12).' }) @IsString() @Length(1, 100) product_version!: string;
  @ApiProperty({ description: 'Capa del producto (p. ej. lossyear, treecover2000, forest2020).' }) @IsString() @Matches(/^[A-Za-z0-9_.-]{2,60}$/) layer!: string;
  @ApiProperty({ description: 'Cómo se interpretan los valores de la capa, tal como lo documenta la fuente (p. ej. {"0":"sin pérdida","1..24":"año 2001..2024"}). No se infiere.' }) @IsObject() value_encoding!: Record<string, unknown>;
  @ApiProperty({ description: 'Inicio del periodo que representa el producto (AAAA-MM-DD).' }) @IsISO8601() period_start!: string;
  @ApiProperty({ description: 'Fin del periodo que representa el producto (AAAA-MM-DD).' }) @IsISO8601() period_end!: string;
  @ApiProperty({ description: 'Resolución nominal en metros, según la ficha.' }) @IsNumber() @Min(0.01) resolution_m!: number;
  @ApiProperty({ description: 'Ficha oficial (https) del producto.' }) @IsString() @Matches(/^https:\/\/\S+$/) source_url!: string;
  @ApiProperty({ description: 'Licencia tal como figura en la ficha. No se presume.' }) @IsString() @Length(3, 300) license!: string;
  @ApiProperty({ description: 'Texto de atribución exigido por la fuente.' }) @IsString() @Length(3, 500) attribution!: string;
  @ApiProperty({ description: 'Qué se verificó en la ficha (10–1000 caracteres).' }) @IsString() @Length(10, 1000) source_note!: string;
  @ApiPropertyOptional({ description: 'true retira el producto: deja de contar sin borrarlo.' }) @IsOptional() @IsBoolean() retired?: boolean;
  @ApiPropertyOptional({ description: 'Registro vigente que corrige. Obligatorio si ya existe uno para esa llave.' }) @IsOptional() @IsUUID() supersedes_id?: string;
}

export class RegisterRasterTileDto {
  @ApiProperty() @IsUUID() operation_id!: string;
  @ApiProperty() @IsUUID() product_id!: string;
  @ApiProperty({ description: 'Identificador de la tesela en la fuente (p. ej. 00N_080W).' }) @IsString() @Matches(/^[A-Za-z0-9_.-]{2,80}$/) tile_key!: string;
  @ApiProperty({ description: 'GeoJSON Polygon (WGS84) con la envolvente REAL de la tesela, leída del archivo o de la ficha.' }) @IsObject() bounds_geojson!: Record<string, unknown>;
  @ApiProperty({ description: 'Sistema de coordenadas del archivo (p. ej. EPSG:4326).' }) @IsString() @Length(3, 60) crs!: string;
  @ApiPropertyOptional({ description: 'Valor «sin dato» del archivo, si lo declara.' }) @IsOptional() @IsNumber() nodata?: number;
  @ApiProperty({ description: 'SHA-256 (hex minúsculas) del archivo exacto.' }) @IsString() @Matches(/^[0-9a-f]{64}$/) file_sha256!: string;
  @ApiProperty() @IsInt() @Min(1) size_bytes!: number;
  @ApiProperty({ description: 'Dónde está guardado el archivo dentro de la plataforma (referencia interna, no una URL pública).' }) @IsString() @Length(3, 300) storage_ref!: string;
}

@Injectable()
export class RasterRegistryService {
  constructor(@Inject(DB) private readonly db: Kysely<Database>, private readonly authz: AuthorizationService, private readonly audit: AuditService) {}

  async registerProduct(user: AuthUser, dto: RegisterRasterProductDto, requestId?: string) {
    this.authz.requirePlatform(user, SATELLITE_COVERAGE_MANAGE as never);
    const prior = (await sql<{ id: string; dataset_key: string; product_version: string; layer: string }>`SELECT id, dataset_key, product_version, layer FROM satellite_raster_products WHERE operation_id = ${dto.operation_id}`.execute(this.db)).rows[0];
    if (prior) {
      if (prior.dataset_key !== dto.dataset_key || prior.product_version !== dto.product_version || prior.layer !== dto.layer) throw conflict('OPERATION_ID_REUSED', 'Ese identificador de operación ya se usó con otro producto.');
      return { replayed: true, product: { id: prior.id } };
    }
    if (dto.period_start > dto.period_end) throw new AppError(422, 'RASTER_PERIOD_INVALID', 'El inicio del periodo no puede ser posterior a su fin.');
    if (Object.keys(dto.value_encoding).length === 0) throw new AppError(422, 'RASTER_ENCODING_REQUIRED', 'Declara cómo se interpretan los valores de la capa, según la fuente.', [{ field: 'value_encoding', reason: 'REQUIRED' }]);
    const exists = (await sql<{ id: string }>`SELECT id FROM satellite_raster_products WHERE provider_code = ${RASTER_PROVIDER_CODE} AND dataset_key = ${dto.dataset_key} AND product_version = ${dto.product_version} AND layer = ${dto.layer}
         AND NOT EXISTS (SELECT 1 FROM satellite_raster_products n WHERE n.supersedes_id = satellite_raster_products.id)`.execute(this.db)).rows[0];
    if (exists && dto.supersedes_id !== exists.id) throw conflict('RASTER_PRODUCT_EXISTS', 'Ese producto, versión y capa ya existen; si lo corriges, indica cuál sustituyes con supersedes_id.');
    if (!exists && dto.supersedes_id) throw new AppError(422, 'RASTER_SUPERSEDES_INVALID', 'No hay un registro previo que corregir.');
    const id = randomUUID();
    try {
      await this.db.transaction().execute(async (trx) => {
        await sql`
          INSERT INTO satellite_raster_products (id, provider_code, dataset_key, dataset_name, product_version, layer, value_encoding, period_start, period_end, resolution_m, source_url, license, attribution, source_note, retired, registered_by, supersedes_id, operation_id)
          VALUES (${id}, ${RASTER_PROVIDER_CODE}, ${dto.dataset_key}, ${dto.dataset_name.trim()}, ${dto.product_version.trim()}, ${dto.layer}, ${JSON.stringify(dto.value_encoding)}::jsonb, ${dto.period_start}::date, ${dto.period_end}::date, ${dto.resolution_m},
                  ${dto.source_url}, ${dto.license.trim()}, ${dto.attribution.trim()}, ${dto.source_note.trim()}, ${dto.retired ?? false}, ${user.id}, ${dto.supersedes_id ?? null}, ${dto.operation_id})`.execute(trx);
        await this.audit.record(trx, { organizationId: null, actorUserId: user.id, action: 'satellite.raster_product_registered', entityType: 'satellite_raster_product', entityId: id, requestId, result: 'SUCCESS', reason: dto.source_note.trim(),
          after: { dataset_key: dto.dataset_key, product_version: dto.product_version, layer: dto.layer, license: dto.license, source_url: dto.source_url, supersedes_id: dto.supersedes_id ?? null } });
      });
    } catch (e) {
      // Dos correcciones simultáneas del mismo registro: la base solo admite un sucesor.
      if (/sat_raster_product_one_successor/.test(String((e as { message?: string }).message ?? ''))) throw conflict('RASTER_PRODUCT_EXISTS', 'Otra persona ya corrigió ese registro. Recarga y revisa.');
      throw e;
    }
    return { replayed: false, product: { id }, note: 'Registrar el producto no descarga ni analiza nada: falta registrar sus teselas con su SHA-256.' };
  }

  async registerTile(user: AuthUser, dto: RegisterRasterTileDto, requestId?: string) {
    this.authz.requirePlatform(user, SATELLITE_COVERAGE_MANAGE as never);
    const prior = (await sql<{ id: string; product_id: string; tile_key: string; file_sha256: string }>`SELECT id, product_id, tile_key, file_sha256 FROM satellite_raster_tiles WHERE operation_id = ${dto.operation_id}`.execute(this.db)).rows[0];
    if (prior) {
      if (prior.product_id !== dto.product_id || prior.tile_key !== dto.tile_key || prior.file_sha256 !== dto.file_sha256) throw conflict('OPERATION_ID_REUSED', 'Ese identificador de operación ya se usó con otra tesela.');
      return { replayed: true, tile: { id: prior.id } };
    }
    const product = (await sql<{ id: string; retired: boolean; successor: boolean }>`
      SELECT p.id, p.retired, EXISTS (SELECT 1 FROM satellite_raster_products n WHERE n.supersedes_id = p.id) AS successor FROM satellite_raster_products p WHERE p.id = ${dto.product_id}`.execute(this.db)).rows[0];
    if (!product) throw new AppError(422, 'RASTER_PRODUCT_UNKNOWN', 'El producto no figura en el registro.', [{ field: 'product_id', reason: 'UNKNOWN' }]);
    if (product.retired || product.successor) throw new AppError(409, 'RASTER_PRODUCT_NOT_CURRENT', 'Ese producto está retirado o fue sustituido: registra la tesela en el vigente.', [{ field: 'product_id', reason: 'NOT_CURRENT' }]);
    if ((dto.bounds_geojson as { type?: string }).type !== 'Polygon') throw new AppError(422, 'RASTER_BOUNDS_INVALID', 'La envolvente debe ser un Polygon GeoJSON.', [{ field: 'bounds_geojson', reason: 'TYPE' }]);
    if ((await sql`SELECT 1 FROM satellite_raster_tiles WHERE product_id = ${dto.product_id} AND tile_key = ${dto.tile_key}`.execute(this.db)).rows[0]) throw conflict('RASTER_TILE_EXISTS', 'Esa tesela ya está registrada para el producto; una corrección exige un producto nuevo que sustituya al anterior.');
    const id = randomUUID();
    try {
      await this.db.transaction().execute(async (trx) => {
        await sql`
          INSERT INTO satellite_raster_tiles (id, product_id, tile_key, bounds, crs, nodata, file_sha256, size_bytes, storage_ref, registered_by, operation_id)
          VALUES (${id}, ${dto.product_id}, ${dto.tile_key}, ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(dto.bounds_geojson)}), 4326), ${dto.crs.trim()}, ${dto.nodata ?? null}, ${dto.file_sha256}, ${dto.size_bytes}, ${dto.storage_ref.trim()}, ${user.id}, ${dto.operation_id})`.execute(trx);
        await this.audit.record(trx, { organizationId: null, actorUserId: user.id, action: 'satellite.raster_tile_registered', entityType: 'satellite_raster_tile', entityId: id, requestId, result: 'SUCCESS',
          after: { product_id: dto.product_id, tile_key: dto.tile_key, file_sha256: dto.file_sha256, size_bytes: dto.size_bytes } });
      });
    } catch (e) {
      if (/ST_GeomFromGeoJSON|geometry|parse error|Invalid GeoJSON|satellite_raster_tiles_bounds_check/i.test(String((e as { message?: string }).message ?? ''))) throw new AppError(422, 'RASTER_BOUNDS_INVALID', 'La envolvente no es una geometría GeoJSON válida (WGS84).', [{ field: 'bounds_geojson', reason: 'INVALID' }]);
      throw e;
    }
    return { replayed: false, tile: { id }, note: 'Queda constancia del archivo exacto (SHA-256). El análisis y la cobertura calculada llegan en fases posteriores y exigen proveedor TL_RASTER con operaciones y decisión de selección.' };
  }

  async list(user: AuthUser, datasetKey?: string) {
    this.authz.requirePlatform(user, SATELLITE_COVERAGE_MANAGE as never);
    const rows = await sql<{ id: string; dataset_key: string; dataset_name: string; product_version: string; layer: string; period_start: string; period_end: string; resolution_m: string; source_url: string; license: string; attribution: string; retired: boolean; registered_at: string; supersedes_id: string | null; current: boolean; tiles: number }>`
      SELECT p.id, p.dataset_key, p.dataset_name, p.product_version, p.layer, p.period_start::text, p.period_end::text, p.resolution_m::text, p.source_url, p.license, p.attribution, p.retired, p.registered_at, p.supersedes_id,
             NOT EXISTS (SELECT 1 FROM satellite_raster_products n WHERE n.supersedes_id = p.id) AS current, (SELECT count(*)::int FROM satellite_raster_tiles t WHERE t.product_id = p.id) AS tiles
        FROM satellite_raster_products p WHERE (${datasetKey ?? null}::text IS NULL OR p.dataset_key = ${datasetKey ?? null}) ORDER BY p.dataset_key, p.product_version, p.layer, p.registered_at DESC`.execute(this.db);
    return { products: rows.rows, note: 'Solo cuentan los productos vigentes y no retirados. La lista de teselas por producto no se devuelve aquí.' };
  }
}

@ApiTags('satellite')
@ApiBearerAuth()
@Controller('api/v1')
export class RasterRegistryController {
  constructor(private readonly service: RasterRegistryService) {}

  @Post('platform/satellite/raster-products') registerProduct(@CurrentUser() u: AuthUser, @Body() dto: RegisterRasterProductDto, @Req() req: AuthedRequest) { return this.service.registerProduct(u, dto, req.requestId); }
  @Post('platform/satellite/raster-tiles') registerTile(@CurrentUser() u: AuthUser, @Body() dto: RegisterRasterTileDto, @Req() req: AuthedRequest) { return this.service.registerTile(u, dto, req.requestId); }
  @Get('platform/satellite/raster-products') list(@CurrentUser() u: AuthUser, @Query('dataset_key') datasetKey?: string) { return this.service.list(u, datasetKey); }
}
