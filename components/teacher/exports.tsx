"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Alert, Button, Dialog } from "@/components/ui";
import { useDownload } from "@/lib/hooks/use-download";

/** The version without names is the default. The one with names takes a second, deliberate step. */
export function ExportButtons({ url, filename }: { url: (identified: boolean) => string; filename: string }) {
  const { download, busyUrl } = useDownload();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" className="max-sm:w-full" icon={<Download size={16} aria-hidden />} loading={busyUrl === url(false)} onClick={() => download(url(false), `${filename}-no-names.csv`)}>
        Export without names
      </Button>
      <Button size="sm" variant="secondary" className="max-sm:w-full" icon={<Download size={16} aria-hidden />} onClick={() => setAsking(true)}>Export with names</Button>
      <Dialog
        open={asking} onClose={() => setAsking(false)} size="sm" title="Export with student names?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>Cancel</Button>
            <Button loading={busyUrl === url(true)} onClick={async () => { await download(url(true), `${filename}-with-names.csv`); setAsking(false); }}>Export with names</Button>
          </>
        }
      >
        <Alert tone="warning">
          This file has names next to account results. It&apos;s a student record, so keep it where your school allows and don&apos;t share it with the class. This export goes in your activity log.
        </Alert>
      </Dialog>
    </>
  );
}
