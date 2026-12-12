import type React from "react";
import { createContext, useContext, useEffect, useState } from "react";
import EventDispatcher from "#/utils/event-dispatcher";
import styles from "./style.module.scss";

export class Loading {
  private id: string;
  private state: Loader;

  constructor(id: string, state: Loader) {
    this.id = id;
    this.state = state;
  }

  public remove(): void {
    this.state.removeLoaderById(this.id);
  }
}

const LoaderContext = createContext<Loader | null>(null);

const LoaderProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [loader] = useState(() => new Loader());
  return (
    <LoaderContext.Provider value={loader}>{children}</LoaderContext.Provider>
  );
};

const useLoader = (): Loader => {
  const context = useContext(LoaderContext);
  if (!context) {
    throw new Error("useLoader 必須在 LoaderProvider 內使用");
  }
  return context;
};

type EventDefinitions = {
  StateChanged: { detail: boolean };
};

export type LoaderEvent<T extends keyof EventDefinitions> = EventDefinitions[T];

class Loader extends EventDispatcher<EventDefinitions> {
  public static readonly Component: React.FC = () => {
    const loader = useLoader();
    const [loading, setLoading] = useState(loader.isLoading);

    useEffect(() => {
      const stateChangedHandler = (e: LoaderEvent<"StateChanged">) => {
        setLoading(e.detail);
      };

      loader.on("StateChanged", stateChangedHandler);

      return () => {
        loader.off("StateChanged", stateChangedHandler);
      };
    }, [loader]);

    if (!loading) {
      return null;
    }

    return (
      <div className={styles.loader}>
        <div></div>
      </div>
    );
  };

  private loadings: { [loadingId: string]: Loading } = {};
  private state: boolean = false;

  public append(): Loading {
    const id = crypto.randomUUID();
    const loading = new Loading(id, this);

    this.loadings[id] = loading;

    this.updateLoader();
    return loading;
  }

  public removeLoaderById(loadingId: string): void {
    delete this.loadings[loadingId];

    this.updateLoader();
  }

  private updateLoader(): void {
    const newState = Object.keys(this.loadings).length > 0;
    if (newState !== this.state) {
      this.state = newState;
      this.emit("StateChanged", { detail: newState });
    }
  }

  public get isLoading(): boolean {
    return this.state;
  }
}

export default Loader;
export { Loader, LoaderProvider, useLoader };
