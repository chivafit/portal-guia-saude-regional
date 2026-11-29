import { PodcastCatalog } from "@/components/PodcastCatalog";
import { podcastCatalogEpisodes } from "@/lib/public-podcasts";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("Podcast Conexão Saúde", "Episódios e entrevistas do Conexão Saúde com profissionais da região.", "/podcast");

export default function PodcastPage() {
  return <PodcastCatalog episodes={podcastCatalogEpisodes().map((episode) => ({
    slug: episode.slug, guest: episode.guest, role: episode.role, topic: episode.topic,
    publishedAt: episode.publishedAt, duration: episode.duration, status: episode.status,
    episodeUrl: episode.episodeUrl, audioUrl: episode.audioUrl, imageUrl: episode.imageUrl,
    professionalSlugs: episode.professionalSlugs, guestPhoto: episode.guestPhoto, guestArea: episode.guestArea,
  }))} />;
}
