import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { DayPicker } from "react-day-picker";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

const navButton = cn(
  buttonVariants({ variant: "outline" }),
  "absolute top-0.5 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
);

const chevrons = { down: ChevronDown, left: ChevronLeft, right: ChevronRight, up: ChevronUp };

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-3", className)}
      classNames={{
        months: "relative flex flex-col gap-4 sm:flex-row",
        month: "space-y-4",
        nav: "absolute inset-x-0 top-0 z-10",
        month_caption: "flex min-h-7 items-center justify-center pt-1",
        caption_label: "text-sm font-medium",
        button_previous: cn(navButton, "left-1"),
        button_next: cn(navButton, "right-1"),
        month_grid: "w-full border-collapse space-y-1",
        weekdays: "flex",
        weekday: "text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]",
        week: "flex w-full mt-2",
        day: "relative h-9 w-9 p-0 text-center text-sm focus-within:z-20",
        day_button: cn(buttonVariants({ variant: "ghost" }), "h-9 w-9 p-0 font-normal"),
        selected: "bg-accent first:rounded-l-md last:rounded-r-md [&>button]:bg-primary [&>button]:text-primary-foreground [&>button:hover]:bg-primary [&>button:focus]:bg-primary",
        today: "[&:not([data-selected])>button]:bg-accent [&:not([data-selected])>button]:text-accent-foreground",
        outside: "[&>button]:text-muted-foreground [&>button]:opacity-50 data-[selected=true]:bg-accent/50 [&[data-selected]>button]:bg-accent/50 [&[data-selected]>button]:opacity-30",
        disabled: "[&>button]:text-muted-foreground [&>button]:opacity-50",
        range_start: "rounded-l-md",
        range_end: "rounded-r-md",
        range_middle: "[&>button]:bg-accent [&>button]:text-accent-foreground",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation = "left", className }) => {
          const Icon = chevrons[orientation];
          return <Icon className={cn("h-4 w-4", className)} aria-hidden="true" />;
        },
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
