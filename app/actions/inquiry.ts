'use server'

import { createSupabaseClient, tenantId } from '@/lib/supabase'
import {
  createSupabaseCaptchaContextFromEnv,
  verifyCaptchaSubmission,
} from '@/lib/inquiry-captcha'

export type InquiryType =
  | 'General Inquiry'
  | 'Request a Quote'
  | 'Discuss Your Process'
  | 'Send Your Samples'
  | 'Product-Specific Inquiry'
  | 'Technical Support'

export interface InquiryFormState {
  success: boolean
  error: string | null
  fieldErrors?: Record<string, string>
  captchaRefreshKey?: number
}

export interface InquiryPayload {
  name: string
  email: string
  phone: string
  company: string
  country: string
  inquiryType: InquiryType | string
  productModel?: string
  application?: string
  workpieceMaterial?: string
  desiredCoating?: string
  expectedCapacity?: string
  message: string
}

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export async function submitInquiry(
  prevState: InquiryFormState,
  formData: FormData,
): Promise<InquiryFormState> {
  // Extract and trim all fields
  const name             = (formData.get('name')             as string | null)?.trim() ?? ''
  const email            = (formData.get('email')            as string | null)?.trim() ?? ''
  const phone            = (formData.get('phone')            as string | null)?.trim() ?? ''
  const company          = (formData.get('company')          as string | null)?.trim() ?? ''
  const country          = (formData.get('country')          as string | null)?.trim() ?? ''
  const inquiryType      = (formData.get('inquiryType')      as string | null)?.trim() ?? ''
  const productModel     = (formData.get('productModel')     as string | null)?.trim() ?? ''
  const application      = (formData.get('application')      as string | null)?.trim() ?? ''
  const workpieceMaterial= (formData.get('workpieceMaterial')as string | null)?.trim() ?? ''
  const desiredCoating   = (formData.get('desiredCoating')   as string | null)?.trim() ?? ''
  const expectedCapacity = (formData.get('expectedCapacity') as string | null)?.trim() ?? ''
  const message          = (formData.get('message')          as string | null)?.trim() ?? ''
  const captchaScope     = (formData.get('captchaScope')     as string | null)?.trim() ?? ''
  const captchaToken     = (formData.get('captchaToken')     as string | null)?.trim() ?? ''
  const captchaAnswer    = (formData.get('captchaAnswer')    as string | null)?.trim() ?? ''
  const captchaRefreshKey = (prevState.captchaRefreshKey ?? 0) + 1

  try {
    const secret = process.env.CAPTCHA_SECRET?.trim() ?? ''
    const context = createSupabaseCaptchaContextFromEnv()
    const captchaStore = context.store
    const captchaTenantId = context.tenantId
    const captchaSiteScope = context.siteScope
    const captcha = await verifyCaptchaSubmission({
      secret,
      store: captchaStore,
      tenantId: captchaTenantId,
      siteScope: captchaSiteScope,
      scope: captchaScope,
      token: captchaToken,
      answer: captchaAnswer,
    })
    if (!captcha.ok) {
      return { success: false, error: 'The verification code is invalid or expired. Please try the new image.', captchaRefreshKey }
    }
  } catch {
    return { success: false, error: 'Verification is temporarily unavailable. Please try again later.', captchaRefreshKey }
  }

  // Field-level validation
  const fieldErrors: Record<string, string> = {}
  if (!name)          fieldErrors.name    = 'Name is required.'
  if (!email)         fieldErrors.email   = 'Business email is required.'
  if (email && !validateEmail(email)) fieldErrors.email = 'Please enter a valid email address.'
  if (!company)       fieldErrors.company = 'Company name is required.'
  if (!country)       fieldErrors.country = 'Country / Region is required.'
  if (!inquiryType)   fieldErrors.inquiryType = 'Please select an inquiry type.'
  if (!message)       fieldErrors.message = 'Message is required.'

  if (Object.keys(fieldErrors).length > 0) {
    return { success: false, error: 'Please correct the highlighted fields.', fieldErrors, captchaRefreshKey }
  }

  const payload: InquiryPayload = {
    name, email, phone, company, country, inquiryType,
    productModel, application, workpieceMaterial, desiredCoating,
    expectedCapacity, message,
  }

  const supabase = createSupabaseClient()
  if (!supabase) return { success: false, error: 'Online submission is not configured. Please email info@huaningpvd.com.', captchaRefreshKey }
  const details = [payload.message, payload.country && `Country / Region: ${payload.country}`, payload.application && `Application: ${payload.application}`, payload.workpieceMaterial && `Workpiece material: ${payload.workpieceMaterial}`, payload.desiredCoating && `Desired coating: ${payload.desiredCoating}`, payload.expectedCapacity && `Expected capacity: ${payload.expectedCapacity}`].filter(Boolean).join('\n\n')
  const { error: dbError } = await supabase.from('inquiries').insert({ tenant_id: tenantId, name: payload.name, email: payload.email, phone: payload.phone, company: payload.company, subject: [payload.inquiryType, payload.productModel].filter(Boolean).join(' — '), message: details })
  if (dbError) {
    console.error('[inquiry] insert failed:', dbError.message)
    return { success: false, error: 'We could not record your inquiry. Please email us directly.', captchaRefreshKey }
  }
  return { success: true, error: null }
}
