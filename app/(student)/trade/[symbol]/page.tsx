import type { Metadata } from "next";
import { AssetView } from "@/components/student/asset-view";
import { symbolFromParam } from "@/components/shared/text";

type Props = { params: Promise<{ symbol: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${symbolFromParam((await params).symbol)}` };
}

export default async function Page({ params }: Props) {
  const symbol = symbolFromParam((await params).symbol);
  return <AssetView key={symbol} symbol={symbol} />;
}
