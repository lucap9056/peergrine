import type React from "react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import EventDispatcher from "#/utils/event-dispatcher";
import styles from "./style.module.scss";

interface Page {
  name: string;
  component: React.ReactNode;
}

const SidePagesContext = createContext<SidePages | null>(null);

export const useSidePages = (): SidePages => {
  const context = useContext(SidePagesContext);
  if (!context) {
    throw new Error(
      "useSidePages must be used within a SidePagesContext.Provider",
    );
  }
  return context;
};

export type SidePagesEvent<T extends keyof EventDefinitions> =
  EventDefinitions[T];

export type SidePageNames = "channels" | "connection" | "settings" | "";

type EventDefinitions = {
  PageChanged: { detail: Page };
};

export default class SidePages extends EventDispatcher<EventDefinitions> {
  public static readonly Provider: React.FC<{
    pages: { [name: string]: React.ReactNode };
    children: React.ReactNode;
  }> = ({ pages, children }) => {
    const [sidePages] = useState(() => {
      const sp = new SidePages();
      for (const name in pages) {
        sp.add(name, pages[name]);
      }
      return sp;
    });

    return (
      <SidePagesContext.Provider value={sidePages}>
        {children}
      </SidePagesContext.Provider>
    );
  };

  public static readonly PAGE_NAMES = {
    CHANNELS: "channels",
    CONNECTION: "connection",
    SETTINGS: "settings",
  } as const;

  public static readonly EmptyPage: Page = {
    name: "",
    component: <></>,
  };

  public static readonly Component: React.FC = () => {
    const sidePages = useSidePages();
    const [page, setPage] = useState<Page>(SidePages.EmptyPage);
    const [containerStyle, setContainerStyle] = useState<React.CSSProperties>(
      {},
    );
    const container = useRef<HTMLDivElement>(null);

    useEffect(() => {
      const pageChanged = (e: SidePagesEvent<"PageChanged">) => {
        setPage(e.detail);
      };

      sidePages.on("PageChanged", pageChanged);
      return () => {
        sidePages.off("PageChanged", pageChanged);
      };
    }, [sidePages]);

    useEffect(() => {
      if (container.current?.firstChild) {
        setContainerStyle({ width: `${container.current.scrollWidth}px` });
      } else {
        setContainerStyle({});
      }
    }, []);

    return (
      <div
        ref={container}
        className={styles.side_page}
        style={containerStyle}
        data-name={page.name}
      >
        {page.component}
      </div>
    );
  };

  private pages: Map<string, Page> = new Map();
  private history: string[] = [];

  public add(name: string, component: React.ReactNode): void {
    this.pages.set(name, { name, component });
  }

  public set(name: string = "") {
    const { pages, history } = this;
    const page = pages.get(name) || SidePages.EmptyPage;

    if (page.name !== SidePages.EmptyPage.name && page.name !== history[0]) {
      const updatedHistory = [page.name, ...this.history.slice(0, 20)];
      this.history = updatedHistory;
    }

    this.emit("PageChanged", { detail: page });
  }

  public getHistory(): string[] {
    return [...this.history];
  }
}
