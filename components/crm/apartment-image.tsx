import { Home } from "lucide-react";
import { cn } from "@/lib/utils";

/** Picture of an apartment, or a house icon on the same background when the listing came without one. */
export function ApartmentImage({ src, className, iconSize = 22 }: { src: string | null; className: string; iconSize?: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- pictures come from any site, so they are not optimized here
  if (src) return <img src={src} alt="" className={cn("bg-sage-200 object-cover", className)} />;
  return <div aria-hidden="true" className={cn("grid place-items-center bg-sage-200 text-forest-700", className)}><Home size={iconSize} /></div>;
}
