import type { WorkbenchPlugin } from '@/extensions/api'
import { sunrise } from '@/extensions/sunrise'

// This is the default entry. A trusted local build may provide another entry via WORKBENCH_PLUGINS.
export default [sunrise] satisfies WorkbenchPlugin[]
