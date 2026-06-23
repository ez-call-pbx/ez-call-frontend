/**
 * GET /demo-data/[dataset]
 *
 * Devolve o seed inicial de um dataset para o presentationClient (modo
 * apresentação). Roda no servidor Next (as factories ficam fora do bundle
 * do cliente).
 *
 * ⚠️ POR QUE NÃO FICA SOB `/api/`: o prefixo `/api/` é convenção de backend e
 * reverse-proxies costumam roteá-lo para a API (ex.: o nginx de dev em
 * `localhost:80` faz `location /api/ → backend`). Sob `/api/` este endpoint
 * era sequestrado pelo proxy e devolvia 404, fazendo o seed do demo falhar.
 * `/demo-data/*` cai no `location /` → frontend em todos os ambientes
 * (:80, :88, :3000 e prod). NÃO mover de volta para `/api/`.
 *
 * @module app/demo-data/[dataset]
 */

import { NextResponse } from "next/server";
import {
  factoryFor,
  FACTORY_VERSIONS,
} from "@/lib/presentation/factories";

export const dynamic = "force-static";

export function generateStaticParams() {
  return Object.keys(FACTORY_VERSIONS).map((dataset) => ({ dataset }));
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ dataset: string }> },
) {
  const { dataset } = await params;
  const factory = factoryFor(dataset);

  if (!factory) {
    return NextResponse.json(
      { error: "unknown dataset", dataset },
      { status: 404 },
    );
  }

  const seedParam = new URL(request.url).searchParams.get("seed");
  const seed = seedParam ? Number(seedParam) : undefined;

  return NextResponse.json({
    data: factory({ seed }),
    generatedAt: new Date().toISOString(),
    factoryVersion: FACTORY_VERSIONS[dataset] ?? 0,
  });
}
