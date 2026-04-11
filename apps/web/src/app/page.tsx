"use client";

import { Suspense } from "react";
import { Canvas, CanvasLoading } from "@/components/canvas";
import { AssistantProvider } from "@/contexts/AssistantContext";
import { GraphProvider } from "@/contexts/GraphContext";
import { ThreadProvider } from "@/contexts/ThreadProvider";
import { UserProvider } from "@/contexts/UserContext";
import { Toaster } from "@/components/ui/toaster";

export default function Home() {
  return (
    <UserProvider>
      <AssistantProvider>
        <ThreadProvider>
          <GraphProvider>
            <Suspense fallback={<CanvasLoading />}>
              <Canvas />
            </Suspense>
            <Toaster />
          </GraphProvider>
        </ThreadProvider>
      </AssistantProvider>
    </UserProvider>
  );
}
