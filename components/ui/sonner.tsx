"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="toaster__icon toaster__icon--success size-4" />
        ),
        info: (
          <InfoIcon className="toaster__icon toaster__icon--info size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="toaster__icon toaster__icon--warning size-4" />
        ),
        error: (
          <OctagonXIcon className="toaster__icon toaster__icon--error size-4" />
        ),
        loading: (
          <Loader2Icon className="toaster__icon toaster__icon--loading size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "toaster__toast cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
