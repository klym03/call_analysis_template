"use client";

import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

function Toaster(props: ToasterProps) {
  return <Sonner richColors closeButton position="top-right" {...props} />;
}

export { Toaster };
