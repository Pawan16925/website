import React, { useState } from 'react';
import { useGym } from '../context/GymContext';
import { Member, Batch } from '../types';
import {
  Users,
  Search,
  Plus,
  Phone,
  Calendar,
  CreditCard,
  MessageCircle,
  RefreshCw,
  ChevronRight,
  AlertTriangle,
  UserPlus
} from 'lucide-react';
import { formatDisplayDate, getDaysRemaining, TODAY_ISO } from '../utils/dateUtils';
import { MemberProfileModal } from '../components/member/MemberProfileModal';
import { DeleteMemberConfirmModal } from '../components/member/DeleteMemberConfirmModal';
import { RenewMemberModal } from '../components/member/RenewMemberModal';
import { WhatsAppQuickSendModal } from '../components/dashboard/WhatsAppQuickSendModal';
import { CollectFeeModal } from '../components/member/CollectFeeModal';
import { GooglePagination } from '../components/common/GooglePagination';
import { CardListSkeleton } from '../components/common/Skeleton';
import { useDebounce } from '../hooks/useDebounce';

interface MembersViewProps {
  onOpenAddMember: () => void;
  selectedMemberFromNav?: Member | null;
}

export const MembersView: React.FC<MembersViewProps> = ({
  onOpenAddMember,
  selectedMemberFromNav
}) => {
  const { members, isDataLoading, dataError, refreshData } = useGym();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterBatch, setFilterBatch] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;

  // Reset to page 1 on filter or search changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filterStatus, filterBatch]);

  const [activeProfileMember, setActiveProfileMember] = useState<Member | null>(
    selectedMemberFromNav || null
  );
  const [deletingMember, setDeletingMember] = useState<Member | null>(null);
  const [renewingMember, setRenewingMember] = useState<Member | null>(null);
  const [whatsAppMember, setWhatsAppMember] = useState<Member | null>(null);
  const [feeMember, setFeeMember] = useState<Member | null>(null);

  // Filter members by search, status & batch
  const filteredMembers = members.filter((member) => {
    const q = debouncedSearch.toLowerCase().trim();
    const nameMatch = (member.member_name || '').toLowerCase().includes(q);
    const phoneMatch = (member.phone || '').includes(q);
    const idMatch = (member.member_id || '').toLowerCase().includes(q);
    const batchMatch = (member.batch || '').toLowerCase().includes(q);
    const matchesSearch = !q || nameMatch || phoneMatch || idMatch || batchMatch;

    let matchesStatus = true;
    const due = member.total_due_amount || 0;
    if (filterStatus === 'active') matchesStatus = member.status === 'active';
    else if (filterStatus === 'expiring_soon') matchesStatus = member.status === 'expiring_soon';
    else if (filterStatus === 'expired') matchesStatus = member.status === 'expired';
    else if (filterStatus === 'payment_due') matchesStatus = due > 0;

    let matchesBatch = true;
    if (filterBatch !== 'all') {
      matchesBatch = member.batch === filterBatch;
    }

    return matchesSearch && matchesStatus && matchesBatch;
  });

  const getStatusChip = (member: Member) => {
    const due = member.total_due_amount || 0;
    const expiry = member.membership_expiry_date || TODAY_ISO;
    const daysLeft = getDaysRemaining(expiry, TODAY_ISO);

    if (due > 0) {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-800 border border-orange-200 text-[11px] font-bold">
          Due ₹{due.toLocaleString('en-IN')}
        </span>
      );
    }

    switch (member.status) {
      case 'active':
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
            Active ({daysLeft}d)
          </span>
        );
      case 'expiring_soon':
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-bold">
            {daysLeft === 0 ? 'Expires Today' : `Expiring in ${daysLeft}d`}
          </span>
        );
      case 'expired':
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-bold">
            Expired
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
            Enrolled
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Network Alert / Retry Banner */}
      {dataError && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{dataError}</span>
          </div>
          <button
            onClick={() => refreshData()}
            className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Top Title Bar */}
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Members</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {members.length} gym member{members.length !== 1 ? 's' : ''} enrolled
          </p>
        </div>
        <button
          onClick={onOpenAddMember}
          className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center space-x-1.5 shadow-md shadow-emerald-600/30 active:scale-95 transition-all cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add Member</span>
        </button>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by member name, phone, ID, or batch..."
          className="w-full pl-10 pr-4 py-3 bg-white rounded-2xl border border-slate-200 text-xs font-medium text-slate-900 shadow-soft-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="absolute right-3.5 top-3.5 text-xs text-slate-400 hover:text-slate-600 font-bold"
          >
            Clear
          </button>
        )}
      </div>

      {/* Filter Tabs & Batch Pills */}
      <div className="space-y-2">
        {/* Status Filter */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: 'All Members', count: members.length },
            {
              id: 'active',
              label: 'Active',
              count: members.filter((m) => m.status === 'active').length
            },
            {
              id: 'expiring_soon',
              label: 'Expiring Soon',
              count: members.filter((m) => m.status === 'expiring_soon').length
            },
            {
              id: 'expired',
              label: 'Expired',
              count: members.filter((m) => m.status === 'expired').length
            },
            {
              id: 'payment_due',
              label: 'Pending Due',
              count: members.filter((m) => (m.total_due_amount || 0) > 0).length
            }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition-all cursor-pointer ${
                filterStatus === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {/* Batch Filter */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: 'All Batches' },
            { id: 'morning', label: 'Morning' },
            { id: 'noon', label: 'Noon' },
            { id: 'evening', label: 'Evening' },
            { id: 'night', label: 'Night' }
          ].map((b) => (
            <button
              key={b.id}
              onClick={() => setFilterBatch(b.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                filterBatch === b.id
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Member Cards List */}
      <div className="space-y-2.5">
        {isDataLoading ? (
          <CardListSkeleton count={4} />
        ) : filteredMembers.length === 0 ? (
          <div className="p-10 bg-white rounded-3xl border border-slate-200 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <p className="font-extrabold text-sm text-slate-900">No members found</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {search || filterStatus !== 'all' || filterBatch !== 'all'
                  ? 'Try clearing the search or filters.'
                  : 'Start by enrolling your first gym member.'}
              </p>
            </div>
            <button
              onClick={onOpenAddMember}
              className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center space-x-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add Member</span>
            </button>
          </div>
        ) : (
          <>
            {filteredMembers
              .slice((currentPage - 1) * pageSize, currentPage * pageSize)
              .map((member) => (
                <div
                  key={member.id}
              className="relative p-4 bg-white rounded-2xl border border-slate-200/90 shadow-soft-sm hover:border-slate-300 transition-all space-y-3 overflow-hidden select-none"
            >
              {/* Member Card Body (Tap opens profile) */}
              <div
                onClick={() => setActiveProfileMember(member)}
                className="cursor-pointer space-y-3"
              >
                {/* Member Card Header */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 text-white font-black text-sm flex items-center justify-center shrink-0">
                      {member.member_name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-extrabold text-sm text-slate-900 truncate">
                          {member.member_name}
                        </h3>
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-500">
                          {member.member_id}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                        <span className="font-semibold text-slate-700">{member.phone}</span>
                        <span>•</span>
                        <span className="uppercase text-[11px] font-bold text-slate-600">
                          {member.batch}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    {getStatusChip(member)}
                  </div>
                </div>

                {/* Plan & Validity strip */}
                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700 truncate max-w-[180px]">
                    {member.plan_name || 'Standard Pass'}
                  </span>
                  <span className="text-slate-500">
                    Till {formatDisplayDate(member.membership_expiry_date)}
                  </span>
                </div>
              </div>

              {/* Action Buttons Row */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-between pt-1 text-xs"
              >
                <button
                  onClick={() => setRenewingMember(member)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Renew</span>
                </button>

                {Number(member.total_due_amount || 0) > 0 && (
                  <button
                    onClick={() => setFeeMember(member)}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-rose-600" />
                    <span>Collect ₹{member.total_due_amount}</span>
                  </button>
                )}

                <button
                  onClick={() => setWhatsAppMember(member)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>WhatsApp</span>
                </button>

                <button
                  onClick={() => setActiveProfileMember(member)}
                  className="px-2 py-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="View Profile"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {/* Google-style Pagination */}
          <GooglePagination
            currentPage={currentPage}
            totalPages={Math.ceil(filteredMembers.length / pageSize) || 1}
            totalRecords={filteredMembers.length}
            pageSize={pageSize}
            onPageChange={(page) => setCurrentPage(page)}
          />
        </>
        )}
      </div>

      {/* Submodals */}
      {activeProfileMember && !deletingMember && (
        <MemberProfileModal
          member={activeProfileMember}
          isOpen={!!activeProfileMember}
          onClose={() => setActiveProfileMember(null)}
          onRequestDelete={(m) => {
            setActiveProfileMember(null);
            setDeletingMember(m);
          }}
        />
      )}

      {/* Delete Confirmation Modal (Always single active modal) */}
      {deletingMember && (
        <DeleteMemberConfirmModal
          member={deletingMember}
          isOpen={!!deletingMember}
          onClose={() => setDeletingMember(null)}
        />
      )}

      {renewingMember && (
        <RenewMemberModal
          member={renewingMember}
          isOpen={!!renewingMember}
          onClose={() => setRenewingMember(null)}
        />
      )}

      {whatsAppMember && (
        <WhatsAppQuickSendModal
          member={whatsAppMember}
          isOpen={!!whatsAppMember}
          onClose={() => setWhatsAppMember(null)}
        />
      )}

      {feeMember && (
        <CollectFeeModal
          member={feeMember}
          isOpen={!!feeMember}
          onClose={() => setFeeMember(null)}
        />
      )}
    </div>
  );
};
