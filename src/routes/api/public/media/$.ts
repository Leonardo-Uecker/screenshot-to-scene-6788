import { createFileRoute } from "@tanstack/react-router";

import { getPublicClient } from "@/lib/supabase-public";

// Serves member-uploaded images. Only image files inside a member folder can be requested.
const PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/;

export const Route = createFileRoute("/api/public/media/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat ?? "";
        if (!PATH.test(path)) return new Response("Not found", { status: 404 });
        const { data, error } = await getPublicClient().storage.from("media").download(path);
        if (error || !data) return new Response("Not found", { status: 404 });
        return new Response(data, {
          headers: {
            "content-type": data.type.startsWith("image/") ? data.type : "application/octet-stream",
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
