"use client";

import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import type { PublicLeasingBuildingOption } from "@/lib/cms/types";
import {
  DIRECT_LEASING_LAYOUTS,
  type DirectLeasingApplicationInput,
} from "@/lib/schemas/direct-leasing";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function DirectLeasingFieldsGrid({
  register,
  control,
  errors,
  buildings,
  isCorporate,
}: {
  register: UseFormRegister<DirectLeasingApplicationInput>;
  control: Control<DirectLeasingApplicationInput>;
  errors: FieldErrors<DirectLeasingApplicationInput>;
  buildings: PublicLeasingBuildingOption[];
  isCorporate: boolean;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-firstName">
          First name <span className="text-destructive">*</span>
        </Label>
        <Input id="direct-firstName" {...register("firstName")} />
        {errors.firstName && (
          <p role="alert" className="text-xs text-destructive">
            {errors.firstName.message}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-lastName">
          Last name <span className="text-destructive">*</span>
        </Label>
        <Input id="direct-lastName" {...register("lastName")} />
        {errors.lastName && (
          <p role="alert" className="text-xs text-destructive">
            {errors.lastName.message}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-email">
          Email <span className="text-destructive">*</span>
        </Label>
        <Input id="direct-email" type="email" {...register("email")} />
        {errors.email && (
          <p role="alert" className="text-xs text-destructive">
            {errors.email.message}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-phone">Phone</Label>
        <Input id="direct-phone" type="tel" {...register("phone")} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-building">Preferred Building</Label>
        <Controller
          name="buildingSlug"
          control={control}
          render={({ field }) => (
            <Select
              value={field.value || "any"}
              onValueChange={(value) =>
                field.onChange(value === "any" || !value ? "" : value)
              }
            >
              <SelectTrigger id="direct-building" className="w-full">
                <SelectValue placeholder="Any Manhattan Building" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any Manhattan Building</SelectItem>
                {buildings.map((b) => (
                  <SelectItem key={b.slug} value={b.slug}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-layout">Apartment Layout</Label>
        <Controller
          name="layout"
          control={control}
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={(value) => {
                if (value) field.onChange(value);
              }}
            >
              <SelectTrigger id="direct-layout" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIRECT_LEASING_LAYOUTS.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-moveInDate">Move-In Date</Label>
        <Input id="direct-moveInDate" type="date" {...register("moveInDate")} />
        {errors.moveInDate && (
          <p role="alert" className="text-xs text-destructive">
            {errors.moveInDate.message}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-moveOutDate">Move-Out Date</Label>
        <Input
          id="direct-moveOutDate"
          type="date"
          {...register("moveOutDate")}
        />
        {errors.moveOutDate && (
          <p role="alert" className="text-xs text-destructive">
            {errors.moveOutDate.message}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-occupants">Occupants</Label>
        <Input
          id="direct-occupants"
          type="number"
          min={1}
          max={8}
          {...register("occupants", { valueAsNumber: true })}
        />
      </div>

      <div className="flex items-center gap-2 self-end pb-2">
        <Controller
          name="isCorporate"
          control={control}
          render={({ field }) => (
            <Checkbox
              id="direct-isCorporate"
              checked={Boolean(field.value)}
              onCheckedChange={(checked) => field.onChange(Boolean(checked))}
            />
          )}
        />
        <Label htmlFor="direct-isCorporate" className="font-normal">
          Corporate / relocation housing application
        </Label>
      </div>

      {isCorporate && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="direct-companyName">
              Company Name <span className="text-destructive">*</span>
            </Label>
            <Input id="direct-companyName" {...register("companyName")} />
            {errors.companyName && (
              <p role="alert" className="text-xs text-destructive">
                {errors.companyName.message}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="direct-corporateContact">
              Corporate Billing / HR Contact
            </Label>
            <Input
              id="direct-corporateContact"
              {...register("corporateContact")}
            />
          </div>
        </>
      )}
    </div>
  );
}
