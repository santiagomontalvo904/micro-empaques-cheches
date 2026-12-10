import Link from "next/link";
import type { ComponentPropsWithoutRef } from "react";
import { PlantIcon, type PlantIconName } from "@/components/plant-icon";

type Action = {
  icon: PlantIconName;
  label: string;
};

function ActionContent({ icon, label }: Action) {
  return (
    <>
      <PlantIcon name={icon} />
      <span className="icon-action-tooltip" aria-hidden="true">{label}</span>
    </>
  );
}

export function IconButton({ icon, label, className, type = "button", ...props }:
  Action & Omit<ComponentPropsWithoutRef<"button">, "children" | "aria-label">) {
  return (
    <button {...props} type={type} className={`icon-action${className ? ` ${className}` : ""}`}
      aria-label={label} data-icon={icon}>
      <ActionContent icon={icon} label={label} />
    </button>
  );
}

export function IconLink({ icon, label, className, ...props }:
  Action & Omit<ComponentPropsWithoutRef<typeof Link>, "children" | "aria-label">) {
  return (
    <Link {...props} className={`icon-action${className ? ` ${className}` : ""}`}
      aria-label={label} data-icon={icon}>
      <ActionContent icon={icon} label={label} />
    </Link>
  );
}
