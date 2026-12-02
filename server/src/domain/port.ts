// A "port" is a slot for something the core needs from the outside world
// (database, mail server, files). The core only knows the interface.
// container.ts plugs in the real implementation once, when the server starts.
export interface Port<T> {
  use(implementation: T): void;
  get(): T;
}

export function definePort<T>(name: string): Port<T> {
  let current: T | null = null;
  return {
    use(implementation: T): void {
      current = implementation;
    },
    get(): T {
      if (current === null) {
        throw new Error(`${name} is not set. Import container.ts before using services.`);
      }
      return current;
    },
  };
}
