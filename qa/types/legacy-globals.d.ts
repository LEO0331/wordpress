// Only the existing UMD export bridge. No Node ambient types leak into browser cores.
declare var module: { exports: unknown } | undefined;
declare var CollectionCore: unknown;
declare var DiscoveryCore: unknown;
