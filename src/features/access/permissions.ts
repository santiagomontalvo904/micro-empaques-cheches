export const permissionResources = [
  { label: "Operación de planta", read: "plant.read", write: "plant.write", detail: "Órdenes, importaciones, asignaciones, producción y adjuntos." },
  { label: "Rutas de producción", read: "plant.read", write: "routes.write", detail: "Cambios en el catálogo y la secuencia de las rutas." },
  { label: "Configuración", read: "plant.read", write: "settings.write", detail: "Cambios en máquinas y operarios." },
  { label: "Usuarios", read: "users.read", write: "users.write", detail: "Cuentas, asignación de roles y estado de acceso." },
  { label: "Roles y permisos", read: "roles.read", write: "roles.write", detail: "Consulta y administración de roles." },
] as const;

export type Permission = (typeof permissionResources)[number]["read" | "write"];
export const permissions = [...new Set(permissionResources.flatMap(({ read, write }) => [read, write]))];
export const reservedPermissions: Permission[] = ["users.write", "roles.write"];

export type AccessRole = {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  systemAdmin: boolean;
};

export type AccessAccount = {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  active: boolean;
  roleId: string;
  roleName: string;
  lastSignIn: string | null;
};

export type AccessSession = {
  id: string;
  name: string;
  email: string;
  role: string;
  permissions: Permission[];
};
