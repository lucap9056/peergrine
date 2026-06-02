import { createFileRoute } from "@tanstack/react-router";
import { LoaderProvider } from "#/components/global/loader";
import Notifications from "#/components/global/notifications";
import Main from "#/pages/main";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return (
    <LoaderProvider>
      <Notifications.Provider>
        <Main />
      </Notifications.Provider>
    </LoaderProvider>
  );
}
