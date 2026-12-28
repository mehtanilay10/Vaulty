import { redirect } from "next/navigation";

export default async function WealthAssetsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  query.set("view", "assets");
  for (const [key, value] of Object.entries(params)) {
    if (key === "view") continue;
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, item);
    } else if (value !== undefined) {
      query.append(key, value);
    }
  }
  redirect(`/my-vault/wealth?${query.toString()}`);
}
