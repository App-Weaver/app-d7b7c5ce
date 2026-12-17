import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "QuillCraft — Paper-Quilled Greeting Cards",
    short_name: "QuillCraft",
    description:
      "Roll, pinch, and align paper strips to craft 2.5D paper-quilled greeting cards.",
    start_url: "/",
    display: "standalone",
    background_color: "#F4EDE1",
    theme_color: "#B45309",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
