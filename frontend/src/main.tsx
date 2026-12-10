import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ZamaProvider } from "@zama-fhe/react-sdk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { WagmiProvider } from "wagmi";

import App from "./App.tsx";
import { wagmiConfig, zamaConfig } from "./config.ts";
import "./index.css";

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        {/* 로컬 모드는 Zama SDK 없이 로컬 FHE 브리지를 쓴다 (src/lib/localFhe.ts) */}
        {zamaConfig ? (
          <ZamaProvider config={zamaConfig}>
            <App />
          </ZamaProvider>
        ) : (
          <App />
        )}
      </QueryClientProvider>
    </WagmiProvider>
  </StrictMode>,
);
